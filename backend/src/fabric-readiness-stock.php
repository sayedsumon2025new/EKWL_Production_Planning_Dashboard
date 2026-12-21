<?php
declare(strict_types=1);
namespace Ekwl;
require_once __DIR__.'/fabric-cutting-readiness.php';
function fcsKey($s): string {return strtoupper(preg_replace('/\s+/u',' ',trim((string)$s)));}
function fcsPcs($s): ?int {
 $s=trim((string)$s);if(strlen($s)>64||!preg_match('/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.0+)?$/D',$s))return null;
 $s=ltrim(explode('.',str_replace(',','',$s))[0],'+0')?:'0';
 if(strlen($s)>16||(strlen($s)===16&&strcmp($s,'9007199254740991')>0))return null;return (int)$s;
}
function fcsDate($s): ?string {$s=trim((string)$s);$d=\DateTimeImmutable::createFromFormat('!Y-m-d',$s);return $d&&$d->format('Y-m-d')===$s?$s:null;}
/** One cumulative snapshot per exact EWO + Color. Never sum duplicate identities. */
function fcsBuild(iterable $source,?array $report=null): array {
 $groups=[];$unkeyed=[];$count=0;
 foreach($source as $r){$v=fcrCells($r['v']);$n=(int)$r['n'];$count++;$ewo=trim($v[0]);$color=fcsKey($v[3]);
  if(!preg_match('/^\d{6}$/D',$ewo)||in_array($color,['','—','-','N/A','NA','NULL','NONE'],true)){$unkeyed[]=$n;continue;}
  $key=json_encode([$ewo,$color],JSON_THROW_ON_ERROR);$groups[$key]??=['ewo'=>$ewo,'color'=>$v[3],'v'=>$v,'refs'=>[]];$groups[$key]['refs'][]=$n;
 }
 $rows=[];
 foreach($groups as $g){$v=$g['v'];$duplicate=count($g['refs'])!==1;$cutIssues=[];$capacityIssues=[];$warnings=[];
  $q=fcsPcs($v[4]);$cut=fcsPcs($v[9]);$ready=fcsPcs($v[10]);$capacity=fcsPcs($v[8]);$remaining=fcsPcs($v[16]);$cutOrder=fcsPcs($v[19]);$snapshot=fcsDate($v[21]);$date=fcsDate($v[25]);
  if($duplicate)$cutIssues[]='Duplicate EWO + Color source rows; quantities are neither selected nor summed.';
  if(fcsKey($v[24])!=='EXACT'||fcsKey($v[18])!==fcsKey($g['color']))$cutIssues[]='Cutting requires an exact Gmt. Color and Cutting Color match.';
  if(fcsKey($v[23])!=='VALID')$cutIssues[]='Cutting Data Status requires review: '.$v[23];
  if($cut===null)$cutIssues[]='Total Cutting PCS is missing, negative, fractional or outside the safe range.';
  if(!$snapshot||!$date||$snapshot>$date)$cutIssues[]='Cutting Snapshot Date / Report Date is missing, invalid or inconsistent.';
  if($snapshot&&$date&&$snapshot<$date)$warnings[]='Cutting snapshot is older than the report date.';
  if($q!==null&&$cut!==null&&$cut>$q)$warnings[]='Reported Cutting exceeds Order Qty; the original cumulative quantity is retained.';
  if($q===null||$q<=0||$cutOrder===null||$cutOrder<=0||$q!==$cutOrder)$capacityIssues[]='Ready to Cut requires matching positive Order Qty and Cutting Order Qty.';
  if(!in_array(fcsKey($v[13]),['READY TO CUT','ORDER CUTTING COMPLETE','CUT EXCEEDS RECEIVED CAPACITY'],true))$capacityIssues[]='Fabric capacity requires source review: '.$v[13];
  if($ready===null||$capacity===null)$capacityIssues[]='Ready to Cut / received capacity PCS is missing or invalid.';
  if($ready!==null&&$capacity!==null&&$cut!==null&&$ready!==max(0,$capacity-$cut))$capacityIssues[]='Ready to Cut differs from received capacity minus cumulative Cutting.';
  if($remaining===null||$q===null||$cut===null||$remaining!==max(0,$q-$cut))$capacityIssues[]='Order Cutting Balance does not match Order Qty minus cumulative Cutting.';
  $capacityIssues=array_values(array_unique(array_merge($cutIssues,$capacityIssues)));
  $usable=$capacityIssues?null:min($ready,$remaining);if($usable!==null&&$ready>$usable)$warnings[]='Reported Ready to Cut is capped by the remaining order quantity.';
  $rows[]=['ewo'=>$g['ewo'],'color'=>$g['color'],'total_cut'=>$cutIssues?null:$cut,'cuttable'=>$usable,'reported_ready'=>$duplicate?null:$ready,'order_qty'=>$duplicate?null:$q,'cutting_order_qty'=>$duplicate?null:$cutOrder,'remaining_order'=>$duplicate?null:$remaining,'received_capacity'=>$duplicate?null:$capacity,'snapshot_date'=>$duplicate?null:$snapshot,'report_date'=>$duplicate?null:$date,'source_rows'=>$g['refs'],'cut_reasons'=>$cutIssues,'capacity_reasons'=>$capacityIssues,'warnings'=>$warnings,'source_status'=>$v[13],'cutting_status'=>$v[23],'color_match'=>$v[24],'cutting_color'=>$v[18]];
 }
 return ['model'=>'fabric-readiness-stock-v1','report'=>$report,'rows'=>$rows,'unkeyed_source_rows'=>$unkeyed,'integrity'=>['complete'=>true,'row_count'=>count($rows),'source_row_count'=>$count,'batch_id'=>$report['id']??null]];
}
function fcsRead(array $u): array {
 if(!can($u,'slide_7')&&!can($u,'slide_20')&&!can($u,'slide_11'))throw new ApiError('Permission denied.',403);
 if(!fcrInstalled())return fcsBuild([]);
 $pdo=db();$pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');$pdo->beginTransaction();
 try{
  $heads=run("SELECT id,file_name,file_sha256,expected_rows,received_rows,source_columns,completed_at FROM ekwl_fabric_cutting_readiness_uploads WHERE state='complete' AND is_active=1 ORDER BY completed_at DESC,id DESC LIMIT 2")->fetchAll();
  if(count($heads)>1)throw new ApiError('Readiness stock has multiple active sources.',409);
  if(!$heads){$pdo->commit();return fcsBuild([]);}$head=$heads[0];
  if(json_decode($head['source_columns'],true,32,JSON_THROW_ON_ERROR)!==fcrHeaders()||(int)$head['expected_rows']!==(int)$head['received_rows'])throw new ApiError('Readiness stock source metadata failed verification.',409);unset($head['source_columns']);
  $pdo->setAttribute(\PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,false);$cursor=run('SELECT * FROM ekwl_fabric_cutting_readiness_rows WHERE batch_id=? ORDER BY source_row_no',[$head['id']]);
  $read=(function()use($cursor){$next=2;while($r=$cursor->fetch()){if((int)$r['source_row_no']!==$next++)throw new ApiError('Readiness stock source order is incomplete.',409);yield ['n'=>(int)$r['source_row_no'],'v'=>array_map(fn($h)=>$r[$h],fcrHeaders())];}})();
  $result=fcsBuild($read,$head);$cursor->closeCursor();$pdo->setAttribute(\PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,true);
  if($result['integrity']['source_row_count']!==(int)$head['expected_rows'])throw new ApiError('Readiness stock source count is incomplete.',409);
  $pdo->commit();return $result;
 }catch(\Throwable $e){if(isset($cursor))$cursor->closeCursor();$pdo->setAttribute(\PDO::MYSQL_ATTR_USE_BUFFERED_QUERY,true);if($pdo->inTransaction())$pdo->rollBack();throw $e;}
}
