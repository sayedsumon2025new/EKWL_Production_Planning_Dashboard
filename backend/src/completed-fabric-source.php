<?php
declare(strict_types=1);
namespace Ekwl;
/** Immutable Completed Fabric cells plus the activation audit as the count receipt. */
function cbSourceHeaders(): array {return ['EWO','Color','Order Qty (PCS)','Body Booking KG','Body Receive KG','Balance KG','Receive %','Status','Matching Type','EWO Status'];}
function cbReadSource(bool $project=false): array {
 if(!(bool)run("SELECT 1 FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='ekwl_completed_fabric_rows'")->fetchColumn())return ['head'=>null,'rows'=>[],'status'=>'Not uploaded'];
 $groups=run('SELECT batch_id,COUNT(*) n,MIN(file_name) file_name,MIN(uploaded_at) uploaded_at,COUNT(DISTINCT file_name) files,COUNT(DISTINCT uploaded_by) owners,MIN(uploaded_by) uploaded_by,SUM(uploaded_by IS NULL) null_owners FROM ekwl_completed_fabric_rows WHERE is_active=1 GROUP BY batch_id')->fetchAll();
 if(!$groups)return ['head'=>null,'rows'=>[],'status'=>'Not uploaded'];
 if(count($groups)!==1||(int)$groups[0]['files']!==1||(int)$groups[0]['owners']!==1||(int)$groups[0]['null_owners']!==0)throw new ApiError('Completed Fabric active snapshot is ambiguous.',409);
 $g=$groups[0];$receipt=run("SELECT id,actor_id,metadata,created_at FROM ekwl_audit_log WHERE action='snapshot.activate' AND target='completed_fabric_rows' AND JSON_UNQUOTE(JSON_EXTRACT(metadata,'$.batch'))=? ORDER BY id DESC LIMIT 1",[$g['batch_id']])->fetch();
 $audit=$receipt?json_decode($receipt['metadata'],true,32,JSON_THROW_ON_ERROR):null;$expected=(int)($audit['rows']??0);
 if($expected<1||$expected!==(int)$g['n']||($receipt['actor_id']??null)!==$g['uploaded_by'])throw new ApiError('Completed Fabric activation row-count receipt failed verification.',409);
 $rows=[];$next=2;foreach(run('SELECT * FROM ekwl_completed_fabric_rows WHERE batch_id=? AND is_active=1 ORDER BY source_row_no',[$g['batch_id']])->fetchAll() as $row){
  if((int)$row['source_row_no']!==$next++)throw new ApiError('Completed Fabric source row sequence is incomplete.',409);
  $cells=[];foreach(cbSourceHeaders() as $h){if(!isset($row[$h])||!is_string($row[$h]))throw new ApiError('Completed Fabric source cells changed type.',409);$cells[]=$row[$h];}
  $rows[]=['n'=>(int)$row['source_row_no'],'v'=>$project?rcProjection('completed',$cells):$cells];
 }
 if(count($rows)!==$expected)throw new ApiError('Completed Fabric source count changed.',409);
 return ['head'=>['id'=>$g['batch_id'],'file_name'=>$g['file_name'],'completed_at'=>$receipt['created_at'],'activation_id'=>(string)$receipt['id'],'expected_rows'=>$expected,'received_rows'=>$expected],'rows'=>$rows,'status'=>'Complete'];
}
