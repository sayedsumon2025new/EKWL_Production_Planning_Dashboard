<?php
declare(strict_types=1);
namespace Ekwl;
require_once __DIR__.'/body-fabric-balance.php';
require_once __DIR__.'/completed-fabric-source.php';
function cbHeaders(): array {return ['EWO No','Buyer','Color','Order Qty\nPCS','Body Booking\nKG','Body Receive\nKG','Pending Receive\nKG','Receive %','Total Cutting\nPCS','Cutting As Of','Booking Consumption\nKG / PCS','Estimated Used\nKG','Estimated Stock After Cutting\nKG','Estimated Remaining Cuttable\nPCS','Fabric-verified Remaining Cuttable\nPCS','Estimated Gap / Surplus\nKG','Source Status','Matching Type','EWO Status','Review Status'];}
function cbNumber($v): ?string {
 if($v===null)return null;$v=trim((string)$v);if(strlen($v)>80||!preg_match('/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/D',$v))return null;return Decimal::normal(ltrim(str_replace(',','',$v),'+'));
}
function cbParts(string $value): array {$negative=str_starts_with($value,'-');$p=explode('.',ltrim($value,'-'));return [ltrim(implode('',$p),'0')?:'0',strlen($p[1]??''),$negative];}
function cbMultiply(string $a,string $b): string {[$x,$sx,$nx]=cbParts($a);[$y,$sy,$ny]=cbParts($b);$digits=gcMultiply($x,$y);$scale=$sx+$sy;if($scale){$digits=str_pad($digits,$scale+1,'0',STR_PAD_LEFT);$digits=substr($digits,0,-$scale).'.'.substr($digits,-$scale);}$n=Decimal::normal($digits);return $nx!==$ny&&$n!=='0'?'-'.$n:$n;}
function cbRatio(string $a,string $b): string {[$x,$sx,$nx]=cbParts($a);[$y,$sy,$ny]=cbParts($b);if($y==='0')return '—';return bbDivide(($nx!==$ny?'-':'').$x.str_repeat('0',$sy),$y.str_repeat('0',$sx));}
function cbFloorRatio(string $a,string $b): string {
 [$x,$sx]=cbParts($a);[$y,$sy]=cbParts($b);$x.=str_repeat('0',$sy);$y.=str_repeat('0',$sx);$remainder='0';$out='';
 foreach(str_split($x) as $digit){$remainder=Decimal::normal($remainder.$digit);$n=0;while(Decimal::cmp($remainder,$y)>=0){$remainder=Decimal::sub($remainder,$y);$n++;}$out.=$n;}return Decimal::normal($out);
}
function cbClose(string $a,string $b): bool {$d=Decimal::sub($a,$b);return Decimal::cmp(ltrim($d,'-'),'0.000001')<=0;}
/** One primary row per canonical EWO/color. Duplicate source quantities are never summed. */
function cbBuild(array $completed,array $sources,array $identity,array $bank): array {
 $groups=[];$cuts=[];$buyers=[];$rfdByPair=[];$bookingByPair=[];$orders=fdrOrderBankIndex($bank);$detail=bbBuild($sources,$identity,$bank);$detailIndex=[];
 foreach($detail['evidence'] as $i=>$e)$detailIndex[$e['pair']][]=$i;
 foreach($sources['cutting']['rows'] as $r){$v=$r['v'];$cuts[fdrPair($v[3],rcColorLabel($identity,'cutting',$v[3],$v[6]))][]=$r;}
 foreach($sources['rfd']['rows'] as $sr){$sv=$sr['v'];$rfdByPair[fdrPair($sv[2],rcColorLabel($identity,'rfd',$sv[2],$sv[6],$sv[7]))][]=$sr;}
 foreach($sources['booking']['rows'] as $sb){$sv=$sb['v'];$bookingByPair[fdrPair($sv[0],rcColorLabel($identity,'booking',$sv[0],$sv[7]))][]=$sb;}
 foreach($bank['rows']??[] as $r){$v=$r['v'];$buyers[fdrPair($v['ewo'],$v['color'])][]=$r;}
 foreach($completed['rows'] as $r){$v=$r['v'];$ewo=rcEwo($v[0]);$color=rcColorLabel($identity,'completed',$v[0],$v[1]);$valid=rcValidEwo($ewo)&&rcColorKey($color)!=='';$key=$valid?fdrPair($ewo,$color):'unresolved:'.$r['n'];$groups[$key]??=['ewo'=>$valid?$ewo:$v[0],'color'=>$color,'valid'=>$valid,'rows'=>[]];$groups[$key]['rows'][]=$r;}
 $rows=[];$evidence=[];$reviewCount=0;
 foreach($groups as $pair=>$g){$raw=$g['rows'];$v=$raw[0]['v'];$issues=[];$blocking=[];$verifiedIssues=[];$duplicate=count($raw)!==1;
  if(!$g['valid'])$blocking[]='Missing or mixed EWO/color identity; review the original source.';
  if($duplicate)$blocking[]='Duplicate Completed EWO + Color rows; no quantities are summed or chosen.';
  $mapping=rcMapping($identity,'completed',$v[0],$v[1]);$match=rcNorm($v[8]);if(!$mapping&&$match!=='EXACT MATCH')$blocking[]='Completed Matching Type requires review; only exact or explicitly approved colors are used.';
  if(rcNorm($v[7])==='NEED REVIEW')$blocking[]='Completed source is marked Need Review.';
  $q=$duplicate?null:cbNumber($v[2]);$b=$duplicate?null:cbNumber($v[3]);$r=$duplicate?null:cbNumber($v[4]);
  if($q===null||Decimal::cmp($q,'0')<=0||str_contains($q,'.'))$blocking[]='Positive whole-piece Completed Order Qty is missing or invalid.';
  if($b===null||Decimal::cmp($b,'0')<=0)$blocking[]='Positive Completed Body Booking KG is missing or invalid.';
  if($r===null||Decimal::cmp($r,'0')<0)$blocking[]='Non-negative Completed Body Receive KG is missing or invalid.';
  $order=$orders[$pair]??null;$buyer=fdrUnique($buyers[$pair]??[],'buyer');$target=$identity['targets'][rcEwo($v[0])][rcColorKey($g['color'])]??null;
  if($target===null)$issues[]='No exact/approved current Order Bank color match.';
  if($buyer==='—')$issues[]='Buyer is missing or conflicting in the current Order Bank.';
  $bankQty=cbNumber($order['quantity']??null);if($bankQty===null)$issues[]='Order Bank quantity is unavailable for cross-check.';elseif($q!==null&&Decimal::cmp($q,$bankQty)!==0)$issues[]='Completed Order Qty differs from Order Bank; Completed remains the primary quantity.';
  $production=fdrProductionSnapshot($cuts[$pair]??[]);$c=$production['cutting']===null?null:fdrText($production['cutting']);if($c===null||Decimal::cmp($c,'0')<0||str_contains($c,'.')){$c=null;$issues[]='Latest cumulative Cutting Total is missing, conflicting, fractional or invalid.';}
  if($c!==null&&$q!==null&&Decimal::cmp($c,$q)>0)$issues[]='Cutting exceeds Completed Order Qty.';
  $pending=$pct=$cons=$used=$stock=$capacity=$verified=$gap='—';$rational=[];
  if(!$blocking){
   $pendingExact=Decimal::sub($b,$r);$pending=cbRatio($pendingExact,'1');$pct=cbRatio(cbMultiply($r,'100'),$b);$cons=cbRatio($b,$q);
   $sourceBalance=cbNumber($v[5]);$sourcePct=cbNumber(rtrim(trim($v[6]),'%'));
   if($sourceBalance!==null&&!cbClose($sourceBalance,$pendingExact))$issues[]='Source Balance KG differs from Booking minus Receive; Pending Receive is recalculated.';
   if($sourcePct!==null&&!cbClose($sourcePct,$pct))$issues[]='Source Receive % differs from Receive / Booking; percentage is recalculated.';
   if((rcNorm($v[7])==='SHORT'&&Decimal::cmp($pendingExact,'0')<=0)||(rcNorm($v[7])==='EXCESS'&&Decimal::cmp($pendingExact,'0')>=0))$issues[]='Source status conflicts with Booking and Receive quantities.';
   if($c!==null){$usedNumerator=cbMultiply($b,$c);$stockNumerator=Decimal::sub(cbMultiply($r,$q),$usedNumerator);$remaining=Decimal::max(['0',Decimal::sub($q,$c)]);$gapNumerator=Decimal::sub($stockNumerator,cbMultiply($b,$remaining));
    $used=cbRatio($usedNumerator,$q);$stock=cbRatio($stockNumerator,$q);$capacity=Decimal::cmp($stockNumerator,'0')<=0?'0':cbFloorRatio($stockNumerator,$b);$gap=cbRatio($gapNumerator,$q);$rational=['used_numerator'=>$usedNumerator,'stock_numerator'=>$stockNumerator,'gap_numerator'=>$gapNumerator,'denominator'=>$q,'capacity_denominator'=>$b];
   }
  }
  $di=$detailIndex[$pair]??[];$bodyRefs=[];$bodyBookRefs=[];$detailBooked='0';$detailReceived='0';$caps=[];
  foreach($di as $i){$dr=$detail['rows'][$i];$de=$detail['evidence'][$i];foreach($de['issues'] as $issue)$verifiedIssues[]=$issue;
   foreach($de['grain']['rfd_rows'] as $n){if(isset($bodyRefs[$n]))$verifiedIssues[]='One receipt is assigned to multiple fabric details.';$bodyRefs[$n]=true;}
   foreach($de['grain']['booking_rows'] as $n){if(isset($bodyBookRefs[$n]))$verifiedIssues[]='One booking is assigned to multiple fabric details.';$bodyBookRefs[$n]=true;}
   $db=cbNumber($dr[5]);$rr=cbNumber($dr[8]);$cp=cbNumber($dr[12]);if($db===null||$rr===null||$cp===null)$verifiedIssues[]='Fabric-level quantity/capacity is unavailable.';else{$detailBooked=Decimal::add($detailBooked,$db);$detailReceived=Decimal::add($detailReceived,$rr);$caps[]=$cp;}
  }
  if(!$di)$verifiedIssues[]='No verified KG Body fabric detail is available.';
  $knownSpecs=[];foreach($rfdByPair[$pair]??[] as $sr){$sv=$sr['v'];$knownSpecs[json_encode([fdrNorm($sv[8]),fdrNorm($sv[9])])]=true;}
  foreach($bookingByPair[$pair]??[] as $sb){$sv=$sb['v'];if(!isset($knownSpecs[json_encode([fdrNorm($sv[5]),fdrNorm($sv[6])])]))$verifiedIssues[]='A booking specification has no receipt detail; required Body fabric coverage cannot be confirmed.';}

  foreach($rfdByPair[$pair]??[] as $sr){$sv=$sr['v'];if(rcNorm($sv[7])==='BODY'&&!isset($bodyRefs[$sr['n']]))$verifiedIssues[]='A Body receipt is missing from the fabric-level verification.';}
  if($b===null||!cbClose($detailBooked,$b)||$r===null||!cbClose($detailReceived,$r))$verifiedIssues[]='Fabric-level Body booking/receive totals do not reconcile to Completed Fabric.';
  if($bankQty===null||$q===null||Decimal::cmp($bankQty,$q)!==0)$verifiedIssues[]='Verified capacity requires matching Completed and Order Bank order quantities.';
  if(!$blocking&&!$verifiedIssues&&$caps&&$c!==null)$verified=Decimal::min(array_merge($caps,[$capacity]));
  if($di&&$verifiedIssues)$issues[]='Fabric-level verification requires review; inspect the detailed reasons.';
  $issues=array_values(array_unique(array_merge($blocking,$issues)));$verifiedIssues=array_values(array_unique($verifiedIssues));$review=$issues?'Needs review':($verified==='—'?'Estimate only':'Verified');if($review==='Needs review')$reviewCount++;
  $sourceText=fn(int $col)=>implode(' | ',array_values(array_unique(array_map(fn($x)=>$x['v'][$col],$raw))));
  $text=fn(?string $n)=>$n===null?'—':cbRatio($n,'1');
  $rows[]=[(string)$g['ewo'],$buyer,(string)$g['color'],$text($q),$text($b),$text($r),$pending,$pct,$c??'—',$production['date']??'—',$cons,$used,$stock,$capacity,$verified,$gap,$sourceText(7),$sourceText(8),$sourceText(9),$review];
  $evidence[]=['pair'=>!$blocking&&$target!==null?$pair:'','logical_pair'=>$pair,'body_only'=>true,'unit'=>'KG','issues'=>$issues,'verified_issues'=>$verifiedIssues,'grain'=>['completed_rows'=>fdrRefs($raw),'rfd_rows'=>array_map('intval',array_keys($bodyRefs)),'booking_rows'=>array_map('intval',array_keys($bodyBookRefs))],'completed_source'=>['headers'=>cbSourceHeaders(),'rows'=>$raw],'booking_lines'=>array_merge(...array_map(fn($i)=>$detail['evidence'][$i]['booking_lines'],$di)),'rfd_source_rows'=>array_values(array_filter($rfdByPair[$pair]??[],fn($sr)=>isset($bodyRefs[$sr['n']]))),'cutting_date'=>$production['date'],'cutting_rows'=>$production['rows'],'order_bank'=>$order,'buyer_rows'=>$buyers[$pair]??[],'color_mapping'=>$mapping,'detail_indices'=>$di,'calculation'=>$rational,'detail_totals'=>['booking'=>$detailBooked,'received'=>$detailReceived],'reconciliation_tolerance_kg'=>'0.000001','estimate_note'=>'Consumption and used/stock/capacity are booking-based estimates. Fabric-verified capacity is the minimum across reconciled required Body fabrics, never the sum.'];
 }
 return ['headers'=>array_map(fn($h)=>str_replace('\\n',"\n",$h),cbHeaders()),'rows'=>$rows,'evidence'=>$evidence,'detail'=>$detail,'review_count'=>$reviewCount,'integrity'=>['complete'=>true,'row_count'=>count($rows),'source_row_count'=>count($completed['rows'])],'model'=>'body-fabric-balance-v2-completed'];
}
function cbAction(array $u,array $b): array {
 requirePermission($u,'slide_22');if(($b['action']??'read')!=='read')throw new ApiError('Body balances are read-only.',403);$pdo=db();$pdo->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');$pdo->beginTransaction();
 try{$completed=cbReadSource();$sources=[];foreach(['rfd','booking','cutting'] as $kind)$sources[$kind]=fdrRawSource($kind);$bank=rcOrderBank(true,true);$stored=rcStoredMappings();$identity=rcContext($sources+['orderbank'=>$bank,'completed'=>$completed],$stored);$out=cbBuild($completed,$sources,$identity,$bank);$out['sources']=array_map(fn($s)=>['head'=>$s['head'],'status'=>$s['status'],'rows'=>count($s['rows'])],['completed'=>$completed]+$sources+['orderbank'=>$bank]);$out['digest']=hash('sha256',json_encode([$out['model'],$completed,$sources,$bank,$identity['entries']],JSON_THROW_ON_ERROR));$pdo->commit();return $out;
 }catch(\Throwable $e){if($pdo->inTransaction())$pdo->rollBack();throw $e;}
}
