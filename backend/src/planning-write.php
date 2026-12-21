<?php
declare(strict_types=1);
namespace Ekwl;
require_once __DIR__.'/decimal.php';
function planningIdentity(array $r,string $table): string {
 return $table==='plan_records'?(string)(int)$r['source_row']:json_encode([ltrim((string)$r['record_id'],'0')?:'0',$r['plan_date']],JSON_THROW_ON_ERROR);
}
function planningSame($a,$b,string $type): bool {
 if($a===null||$b===null)return $a===$b;
 if(str_starts_with($type,'DECIMAL'))return Decimal::normal($a)===Decimal::normal($b);
 if(str_starts_with($type,'TINYINT'))return (bool)$a===(bool)$b;
 return (string)$a===(string)$b;
}
/** Fixed-table, source-keyed staging writes: one parent lock and bounded bulk SQL. */
function insertPlanningRows(string $table,array $rows,array $u): array {
 requirePermission($u,'planning_upload');
 if(!in_array($table,['plan_records','plan_daily'],true)||!$rows||count($rows)>(config()['max_chunk_rows']??800))throw new ApiError('Invalid planning chunk.');
 return transaction(function()use($table,$rows,$u){
  if(!is_array($rows[0]))throw new ApiError('Nonempty row objects required.');
  [, $c]=tableSpec($table);$id=$rows[0]['upload_id']??null;
  if(!is_string($id)||!preg_match('/^[a-f0-9-]{36}$/Di',$id))throw new ApiError('Planning upload ID required.');
  $parent=run('SELECT * FROM ekwl_plan_uploads WHERE id=? FOR UPDATE',[$id])->fetch();
  if(!$parent||$parent['status']!=='processing'||$parent['uploaded_by']!==$u['auth_user_id'])throw new ApiError('Upload is not an owned staging upload.',403);
  $normalized=[];$unique=[];$identities=[];
  foreach($rows as $row){
   if(!is_array($row)||!$row||($row['upload_id']??null)!==$id)throw new ApiError('A planning chunk must belong to one upload.');
   if(array_key_exists('id',$row))throw new ApiError('Planning IDs are assigned by the server.');
   $r=[];foreach($row as $key=>$value){columnSpec((string)$key,$c);$r[$key]=normalizeValue($key,$value,$c);
    if($value!==null&&preg_match('/^VARCHAR\((\d+)\)/',$c['columns'][$key],$limit)&&preg_match_all('/./us',(string)$value)>(int)$limit[1])throw new ApiError('Planning field '.$key.' exceeds '.$limit[1].' characters.');
    if($value!==null&&str_starts_with($c['columns'][$key],'DECIMAL')&&strlen(explode('.',ltrim(Decimal::normal($r[$key]),'-'))[0])>16)throw new ApiError('Planning quantity '.$key.' is outside the supported range.');}
   if($table==='plan_records'){
    if(!isset($r['source_row'])||(int)$r['source_row']<2||(int)$r['source_row']>(int)$parent['row_count']+1)throw new ApiError('Planning source row is outside the file.');
   }else {
    if(!isset($r['record_id'],$r['plan_date'],$r['value'])||!ctype_digit((string)$r['record_id'])||(string)$r['record_id']==='0')throw new ApiError('A valid planning record, date and value are required.');
   }
   $key=planningIdentity($r,$table);$identities[]=$key;$normalized[]=$r;
   if(isset($unique[$key])){foreach($r as $field=>$value)if(!planningSame($value,$unique[$key][$field]??null,$c['columns'][$field]))throw new ApiError('Conflicting planning source identities in one chunk.',409);}
   else $unique[$key]=$r;
  }
  $keys=array_keys($unique);$marks=implode(',',array_fill(0,count($keys),'?'));
  if($table==='plan_records'){
   $where='upload_id=? AND source_row IN ('.$marks.')';$args=array_merge([$id],$keys);
  }else {
   $recordIds=array_values(array_unique(array_map(fn($r)=>ltrim((string)$r['record_id'],'0')?:'0',$unique)));
   $owned=run('SELECT id FROM ekwl_plan_records WHERE upload_id=? AND id IN ('.implode(',',array_fill(0,count($recordIds),'?')).')',array_merge([$id],$recordIds))->fetchAll(\PDO::FETCH_COLUMN);
   if(count($owned)!==count($recordIds))throw new ApiError('Daily cells must reference records in this planning upload.',403);
   $where='upload_id=? AND (record_id,plan_date) IN ('.implode(',',array_fill(0,count($unique),'(?,?)')).')';$args=[$id];foreach($unique as $r)array_push($args,$r['record_id'],$r['plan_date']);
  }
  $stored=[];foreach(run('SELECT * FROM '.ident('ekwl_'.$table).' WHERE '.$where.' FOR UPDATE',$args)->fetchAll() as $r)$stored[planningIdentity($r,$table)]=$r;
  $groups=[];
  foreach($unique as $key=>$r){
   if(isset($stored[$key])){foreach($r as $field=>$value)if(!planningSame($value,$stored[$key][$field]??null,$c['columns'][$field]))throw new ApiError('Source-row retry differs from the staged row.',409);continue;}
   ksort($r);$shape=json_encode(array_keys($r),JSON_THROW_ON_ERROR);$groups[$shape][]=$r;
  }
  foreach($groups as $group){
   $columns=array_keys($group[0]);$values=[];foreach($group as $r)foreach($columns as $column)$values[]=$r[$column];
   run('INSERT INTO '.ident('ekwl_'.$table).' ('.implode(',',array_map(fn($key)=>columnSpec($key,$c),$columns)).') VALUES '.implode(',',array_fill(0,count($group),'('.implode(',',array_fill(0,count($columns),'?')).')')),$values);
  }
  // Re-read by immutable source identity. Never assume contiguous auto IDs.
  $saved=[];foreach(run('SELECT * FROM '.ident('ekwl_'.$table).' WHERE '.$where,$args)->fetchAll() as $r)$saved[planningIdentity($r,$table)]=hydrate($r,$c);
  foreach($identities as $key)if(!isset($saved[$key]))throw new ApiError('Planning chunk read-back failed.',409);
  return array_map(fn($key)=>$saved[$key],$identities);
 });
}
