<?php
declare(strict_types=1);
require __DIR__.'/../../backend/src/bootstrap.php';require __DIR__.'/../../backend/src/fabric-readiness-stock.php';
function checkStock(bool $ok): void {if(!$ok)throw new RuntimeException('Readiness stock model assertion failed.');}
function stockRow(string $ewo='270911',string $color='Black'): array {
 $v=array_fill(0,27,'');foreach([0=>$ewo,3=>$color,4=>'1000.0',8=>'1500',9=>'600',10=>'900',13=>'Ready to Cut',16=>'400.0',18=>$color,19=>'1000',21=>'2026-12-20',23=>'Valid',24=>'Exact',25=>'2026-12-20'] as $i=>$s)$v[$i]=$s;return $v;
}
$base=stockRow();$m=Ekwl\fcsBuild([['n'=>2,'v'=>$base]]);$r=$m['rows'][0];checkStock($r['total_cut']===600&&$r['reported_ready']===900&&$r['cuttable']===400&&$r['remaining_order']===400);
$blue=stockRow('270911','Blue');$other=stockRow('270912','Black');$m=Ekwl\fcsBuild([['n'=>2,'v'=>$base],['n'=>3,'v'=>$blue],['n'=>4,'v'=>$other]]);checkStock(count($m['rows'])===3);
$m=Ekwl\fcsBuild([['n'=>2,'v'=>$base],['n'=>3,'v'=>$base]]);checkStock($m['rows'][0]['total_cut']===null&&$m['rows'][0]['cuttable']===null&&$m['rows'][0]['source_rows']===[2,3]);
foreach([23=>'Cumulative decrease — verify adjustment',24=>'Unmatched',18=>'Navy',9=>'600.5',21=>'2026-12-21',25=>'invalid'] as $i=>$value){$v=$base;$v[$i]=$value;$r=Ekwl\fcsBuild([['n'=>2,'v'=>$v]])['rows'][0];checkStock($r['total_cut']===null&&$r['cuttable']===null);}
foreach([13=>'RFD mapping review',19=>'1001',10=>'901',16=>'401',8=>''] as $i=>$value){$v=$base;$v[$i]=$value;$r=Ekwl\fcsBuild([['n'=>2,'v'=>$v]])['rows'][0];checkStock($r['total_cut']===600&&$r['cuttable']===null);}
$v=$base;$v[9]='1200';$v[8]='1100';$v[10]='0';$v[16]='0';$v[13]='Cut exceeds received capacity';$r=Ekwl\fcsBuild([['n'=>2,'v'=>$v]])['rows'][0];checkStock($r['total_cut']===1200&&$r['cuttable']===0&&count($r['warnings'])>0);
$v=$base;$v[0]='270911 / 270912';$m=Ekwl\fcsBuild([['n'=>2,'v'=>$v]]);checkStock(!$m['rows']&&$m['unkeyed_source_rows']===[2]);
checkStock(Ekwl\fcsPcs('9007199254740992')===null&&Ekwl\fcsPcs('00012.00')===12&&Ekwl\fcsPcs('-1')===null&&Ekwl\fcsPcs('')===null);
checkStock($base===stockRow());echo "PASS strict pair projection, duplicate quarantine, separate cutting/fabric review, safe whole quantities, date guards and remaining-order capacity cap\n";
