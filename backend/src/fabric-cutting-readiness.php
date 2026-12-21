<?php
declare(strict_types=1);
namespace Ekwl;
/** Raw source cells remain strings: no date, number, whitespace or duplicate-row coercion. */
function fcrHeaders(): array {return ['EWO', 'Buyer', 'Style', 'Gmt. Color', 'Order Qty', 'Booking KG', 'RFD Receive KG', 'Consumption', 'Cuttable from Receive PCS', 'Total Cutting PCS', 'Ready to Cut PCS', 'Latest Cut Date', 'Latest Cut Qty PCS', 'Status', 'Estimated Fabric Used KG', 'Estimated Receive Balance KG', 'Order Cutting Balance PCS', 'Cutting Achievement %', 'Cutting Color', 'Cutting Order Qty', 'Order Qty Difference PCS', 'Cutting Snapshot Date', 'Report Date Cut PCS', 'Cutting Data Status', 'Color Match', 'Report Date', 'Wash Planned Allocation KG'];}
function fcrInstalled(): bool {return (int)run("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('ekwl_fabric_cutting_readiness_uploads','ekwl_fabric_cutting_readiness_rows')")->fetchColumn()===2;}
function fcrPrepare(array $u): void {
    requirePermission($u,'admin');
    if(fcrInstalled())return;
    // Additive setup runs only as part of an Admin-requested Readiness upload.
    run("CREATE TABLE IF NOT EXISTS ekwl_fabric_cutting_readiness_uploads (id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,file_name VARCHAR(255) NOT NULL,uploaded_by CHAR(36) NOT NULL,uploaded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),completed_at DATETIME(6) NULL,expected_rows INT UNSIGNED NOT NULL,received_rows INT UNSIGNED NOT NULL DEFAULT 0,source_columns LONGTEXT NOT NULL,file_sha256 CHAR(64) CHARACTER SET ascii NOT NULL,state VARCHAR(16) NOT NULL DEFAULT 'processing',is_active TINYINT(1) NOT NULL DEFAULT 0,KEY ekwl_fabric_cutting_readiness_active (is_active,state,completed_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin");
    run("CREATE TABLE IF NOT EXISTS ekwl_fabric_cutting_readiness_rows (batch_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,source_row_no INT UNSIGNED NOT NULL,".implode(",",array_map(fn($h)=>ident($h)." TEXT NOT NULL",fcrHeaders())).",PRIMARY KEY(batch_id,source_row_no),CONSTRAINT ekwl_fabric_cutting_readiness_batch_fk FOREIGN KEY(batch_id) REFERENCES ekwl_fabric_cutting_readiness_uploads(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin");
}
function fcrBatchId($id): string {if(!is_string($id)||!preg_match('/^[a-f0-9-]{36}$/Di',$id))throw new ApiError('Invalid Readiness upload.');return $id;}
function fcrCells($cells): array {
    if(!is_array($cells)||!array_is_list($cells)||count($cells)!==count(fcrHeaders()))throw new ApiError('Every Readiness row must have exactly 27 source cells.');
    foreach($cells as $cell)if(!is_string($cell)||strlen($cell)>65535)throw new ApiError('Readiness source cells must be strings; numeric/date conversion is not allowed.');
    return $cells;
}
function fcrAction(array $u,array $b): array {
    $action=$b['action']??'read';
    if($action==='read'){requirePermission($u,'slide_11');fcrRead($u);exit;}
    requirePermission($u,'admin');
    if(config()['maintenance']??false)throw new ApiError('Writes paused for maintenance.',503);
    if($action==='begin'){
        $file=$b['file_name']??null;$n=$b['expected_rows']??null;$hash=$b['file_sha256']??null;
        if(!is_string($file)||!strlen(trim($file))||strlen($file)>255||!is_int($n)||$n<1||$n>100000||!is_string($hash)||!preg_match('/^[a-f0-9]{64}$/D',$hash)||($b['headers']??null)!==fcrHeaders())throw new ApiError('Readiness filename, exact source headers, source hash and 1–100,000 rows are required.');
        fcrPrepare($u);$id=uuid();
        run('INSERT INTO ekwl_fabric_cutting_readiness_uploads (id,file_name,uploaded_by,expected_rows,source_columns,file_sha256) VALUES (?,?,?,?,?,?)',[$id,$file,$u['auth_user_id'],$n,json_encode(fcrHeaders(),JSON_THROW_ON_ERROR),$hash]);
        audit('fcr.begin',$id,['rows'=>$n]);return ['id'=>$id,'expected_rows'=>$n];
    }
    if(!in_array($action,['chunk','finalize','abort'],true))throw new ApiError('Unknown Readiness operation.');
    $id=fcrBatchId($b['id']??null);
    if(!fcrInstalled())throw new ApiError('Start an Readiness upload first.',409);
    return transaction(function()use($u,$b,$action,$id){
        $job=run('SELECT * FROM ekwl_fabric_cutting_readiness_uploads WHERE id=? FOR UPDATE',[$id])->fetch();
        if(!$job||$job['uploaded_by']!==$u['auth_user_id'])throw new ApiError('This Readiness upload does not belong to this account.',403);
        if($action==='finalize'&&$job['state']==='complete')return ['id'=>$id,'status'=>'SUCCESS','rows'=>(int)$job['received_rows']];
        if($job['state']!=='processing')throw new ApiError('Readiness upload is no longer staged.',409);
        if($action==='abort'){run('DELETE FROM ekwl_fabric_cutting_readiness_rows WHERE batch_id=?',[$id]);run('DELETE FROM ekwl_fabric_cutting_readiness_uploads WHERE id=?',[$id]);return ['status'=>'ABORTED'];}
        if($action==='chunk'){
            $start=$b['start_row']??null;$rows=$b['rows']??null;
            if(!is_int($start)||$start<2||!is_array($rows)||!array_is_list($rows)||!$rows||count($rows)>250||$start+count($rows)-2>(int)$job['expected_rows'])throw new ApiError('Invalid Readiness source-row chunk.');
            foreach($rows as $cells)fcrCells($cells);
            $received=(int)$job['received_rows'];
            if($start<=$received+1){
                $prior=run('SELECT * FROM ekwl_fabric_cutting_readiness_rows WHERE batch_id=? AND source_row_no>=? AND source_row_no<? ORDER BY source_row_no',[$id,$start,$start+count($rows)])->fetchAll();
                if(count($prior)!==count($rows))throw new ApiError('Readiness retry overlaps an incomplete chunk.',409);
                foreach($prior as $i=>$row)if((int)$row['source_row_no']!==$start+$i||array_map(fn($h)=>$row[$h],fcrHeaders())!==$rows[$i])throw new ApiError('Readiness source retry differs from stored cells.',409);
                return ['received_rows'=>$received,'retry'=>true];
            }
            if($start!==$received+2)throw new ApiError('Readiness rows must be uploaded in their original order.',409);
            $args=[];foreach($rows as $i=>$cells)array_push($args,$id,$start+$i,...$cells);
            $columns=implode(',',array_map(fn($h)=>ident($h),fcrHeaders()));
            run('INSERT INTO ekwl_fabric_cutting_readiness_rows (batch_id,source_row_no,'.$columns.') VALUES '.implode(',',array_fill(0,count($rows),'('.implode(',',array_fill(0,29,'?')).')')),$args);
            run('UPDATE ekwl_fabric_cutting_readiness_uploads SET received_rows=received_rows+? WHERE id=?',[count($rows),$id]);return ['received_rows'=>$received+count($rows)];
        }
        snapshotLock();
        $stats=run('SELECT COUNT(*) n,MIN(source_row_no) lo,MAX(source_row_no) hi FROM ekwl_fabric_cutting_readiness_rows WHERE batch_id=?',[$id])->fetch();$n=(int)$job['expected_rows'];
        if((int)$job['received_rows']!==$n||(int)$stats['n']!==$n||(int)$stats['lo']!==2||(int)$stats['hi']!==$n+1)throw new ApiError('Readiness source-row/count audit failed; previous report remains active.',409);
        run('UPDATE ekwl_fabric_cutting_readiness_uploads SET is_active=0 WHERE is_active=1');
        run("UPDATE ekwl_fabric_cutting_readiness_uploads SET state='complete',is_active=1,completed_at=UTC_TIMESTAMP(6) WHERE id=?",[$id]);
        audit('fcr.activate',$id,['rows'=>$n]);return ['id'=>$id,'status'=>'SUCCESS','rows'=>$n];
    });
}
function fcrRead(array $u): void {
    requirePermission($u,'slide_11');
    if(!fcrInstalled()){jsonOut(['data'=>['headers'=>fcrHeaders(),'report'=>null,'rows'=>[],'integrity'=>['complete'=>true,'row_count'=>0],'setup_required'=>true],'error'=>null]);return;}
    $pdo=db();$pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');$pdo->beginTransaction();
    try{
        $reports=run("SELECT id,file_name,expected_rows,received_rows,source_columns,file_sha256,completed_at FROM ekwl_fabric_cutting_readiness_uploads WHERE state='complete' AND is_active=1 ORDER BY completed_at DESC,id DESC LIMIT 2")->fetchAll();
        if(count($reports)>1)throw new ApiError('Readiness active report selection is ambiguous. Ask an administrator to verify the source.',409);
        $report=$reports[0]??null;
        if(!$report){$pdo->commit();jsonOut(['data'=>['headers'=>fcrHeaders(),'report'=>null,'rows'=>[],'integrity'=>['complete'=>true,'row_count'=>0]],'error'=>null]);return;}
        $headers=json_decode($report['source_columns'],true,16,JSON_THROW_ON_ERROR);unset($report['source_columns']);
        if($headers!==fcrHeaders()||(int)$report['received_rows']!==(int)$report['expected_rows'])throw new ApiError('Readiness report metadata failed verification.',409);
        $stats=run('SELECT COUNT(*) n,MIN(source_row_no) lo,MAX(source_row_no) hi FROM ekwl_fabric_cutting_readiness_rows WHERE batch_id=?',[$report['id']])->fetch();$n=(int)$report['expected_rows'];
        if((int)$stats['n']!==$n||(int)$stats['lo']!==2||(int)$stats['hi']!==$n+1)throw new ApiError('Readiness report rows are incomplete. Refresh or re-upload the original report.',409);
        $pdo->setAttribute(\PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,false);$cursor=run('SELECT * FROM ekwl_fabric_cutting_readiness_rows WHERE batch_id=? ORDER BY source_row_no',[$report['id']]);
        header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
        if(function_exists('ob_gzhandler')&&!ini_get('zlib.output_compression')&&!headers_sent()&&str_contains($_SERVER['HTTP_ACCEPT_ENCODING']??'','gzip'))ob_start('ob_gzhandler',8192);
        $flags=JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES;
        echo '{"data":{"headers":'.json_encode($headers,$flags).',"report":'.json_encode($report,$flags).',"rows":[';$count=0;
        while($row=$cursor->fetch()){
            if((int)$row['source_row_no']!==$count+2)throw new ApiError('Readiness source order changed.',409);
            $cells=fcrCells(array_map(fn($h)=>$row[$h],fcrHeaders()));if($count++)echo ',';echo json_encode($cells,$flags);
        }
        $cursor->closeCursor();$pdo->setAttribute(\PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,true);if($count!==$n)throw new ApiError('Incomplete Readiness read.',409);$pdo->commit();
        echo '],"integrity":'.json_encode(['complete'=>true,'row_count'=>$count,'batch_id'=>$report['id']],$flags).'},"error":null}';
    }catch(\Throwable $e){if(isset($cursor))$cursor->closeCursor();$pdo->setAttribute(\PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,true);if($pdo->inTransaction())$pdo->rollBack();throw $e;}
}
