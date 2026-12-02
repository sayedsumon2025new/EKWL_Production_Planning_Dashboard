<?php
declare(strict_types=1);
require __DIR__.'/../../backend/src/bootstrap.php';
require __DIR__.'/../../backend/src/query.php';
require __DIR__.'/../../backend/src/report-snapshot.php';
function ensurePopup(bool $ok):void {if(!$ok)throw new RuntimeException('Gantt popup SQL filter regression.');}
foreach(['size','accessories','orderbank'] as $type){
 $q=Ekwl\reportSnapshotSpec('gantt-'.$type,['ewo'=>'272657']);[$table,$c]=Ekwl\tableSpec($q['table']);$args=[];
 $where=Ekwl\filterSQL($q['filters'],$c,$args);
 ensurePopup(str_contains(end($where),' REGEXP ?')&&end($args)==='(^|[^0-9])272657([^0-9]|$)');
 ensurePopup($q['fields']!=='*');
 foreach(['',null,[]] as $bad){try{Ekwl\reportSnapshotSpec('gantt-'.$type,['ewo'=>$bad]);throw new RuntimeException('Invalid EWO accepted.');}catch(Ekwl\ApiError $e){ensurePopup($e->status===400);}}
 $q=Ekwl\reportSnapshotSpec('gantt-'.$type,['ewo'=>"x%' OR 1=1 --"]);$args=[];$where=Ekwl\filterSQL($q['filters'],$c,$args);
 ensurePopup(!str_contains(end($where),'OR 1=1')&&end($args)==="%X=%' OR 1==1 --%");
}
echo "PASS fixed Gantt source fields, bound EWO candidates, invalid IDs, narrow projections and quoted/wildcard safety\n";
