<?php
declare(strict_types=1);
require __DIR__.'/body-balance-model.php';
require __DIR__.'/../../backend/src/body-balance-summary.php';
require __DIR__.'/../../backend/src/rfd-converter.php';
function completedFixture(): array {return ['head'=>['id'=>'completed'],'status'=>'Complete','rows'=>[['n'=>2,'v'=>['273099','Black','5000','1000','800','200','80','Short','Exact Match','Running']]]];}
function cbFixtureModel(array $completed,array $s,?array $bank=null,array $maps=[]): array {
 $bank??=['rows'=>[['n'=>2,'v'=>['ewo'=>'273099','color'=>'Black','order_qty'=>'5000','buyer'=>'Carhartt']]]];
 $identity=Ekwl\rcContext($s+['completed'=>$completed,'orderbank'=>$bank],$maps);return Ekwl\cbBuild($completed,$s,$identity,$bank);
}
$s=fixture();$completed=completedFixture();$before=$completed;$m=cbFixtureModel($completed,$s);$r=$m['rows'][0];
ok(count($m['rows'])===1&&count($r)===20,'20 columns and one EWO/color summary');
foreach([3=>'5000',4=>'1000',5=>'800',6=>'200',7=>'80',8=>'3000',10=>'0.2',11=>'600',12=>'200',13=>'1000',14=>'1000',15=>'-200',19=>'Verified'] as $col=>$expected)ok($r[$col]===$expected,'Completed formula '.$col.' got '.$r[$col]);
ok($r[1]==='Carhartt'&&$r[9]==='2026-11-02','Buyer and cutting as-of source');ok($m['evidence'][0]['grain']['completed_rows']===[2]&&$m['evidence'][0]['detail_indices']===[0],'Complete and fabric drilldown source references');ok($completed===$before,'No source mutation');
$x=$s;$body=$x['rfd']['rows'][0];$body['n']=4;$body['v'][8]='Mesh';$body['v'][14]='40';$x['rfd']['rows'][]=$body;$book=$x['booking']['rows'][0];$book['n']=5;$book['v'][1]='MESH';$book['v'][5]='Mesh';$book['v'][11]='100';$x['booking']['rows'][]=$book;
$c=$completed;$c['rows'][0]['v'][3]='1100';$c['rows'][0]['v'][4]='840';$c['rows'][0]['v'][5]='260';$c['rows'][0]['v'][6]='';$m=cbFixtureModel($c,$x);ok(count($m['rows'])===1&&count($m['detail']['rows'])===2,'Multiple fabric rows do not duplicate primary quantities');ok($m['rows'][0][13]==='818'&&$m['rows'][0][14]==='0','Pooled estimate does not override limiting required fabric');
$c=$completed;$c['rows'][]=['n'=>3,'v'=>$c['rows'][0]['v']];$m=cbFixtureModel($c,$s);ok(count($m['rows'])===1&&$m['rows'][0][3]==='—'&&$m['rows'][0][12]==='—'&&$m['rows'][0][19]==='Needs review','Duplicate keys never add or choose quantities');
$x=$s;$x['cutting']['rows']=[];$m=cbFixtureModel($completed,$x);ok($m['rows'][0][10]==='0.2'&&$m['rows'][0][6]==='200'&&$m['rows'][0][8]==='—'&&$m['rows'][0][12]==='—','Missing cutting is unknown, not zero');
$c=$completed;$c['rows'][0]['v'][2]='';$m=cbFixtureModel($c,$s);ok($m['rows'][0][3]==='—'&&$m['rows'][0][10]==='—','Missing Completed order is not replaced by Order Bank');
$c=$completed;$c['rows'][0]['v'][3]='0';$m=cbFixtureModel($c,$s);ok($m['rows'][0][10]==='—','No division by zero');
$c=$completed;$c['rows'][0]['v'][0]='273099 / 271995';$m=cbFixtureModel($c,$s);ok($m['rows'][0][19]==='Needs review'&&$m['evidence'][0]['pair']===''&&$m['rows'][0][12]==='—','Mixed identities remain visible but do not contribute to pair totals');
$c=$completed;$c['rows'][0]['v'][5]='999';$c['rows'][0]['v'][6]='90';$m=cbFixtureModel($c,$s);ok($m['rows'][0][6]==='200'&&$m['rows'][0][7]==='80'&&$m['rows'][0][19]==='Needs review','Pending receipt is not stock; conflicting derived source values are flagged');
$x=$s;$x['rfd']['rows'][0]['v'][14]='799';$m=cbFixtureModel($completed,$x);ok($m['rows'][0][13]==='1000'&&$m['rows'][0][14]==='—','Unreconciled detail does not verify aggregate capacity');
$x=$s;$book=$x['booking']['rows'][0];$book['n']=99;$book['v'][5]='Missing required fabric';$x['booking']['rows'][]=$book;$m=cbFixtureModel($completed,$x);ok($m['rows'][0][14]==='—','Unreceived/unclassified booked fabrics block verified capacity');
$c=$completed;$c['rows'][0]['v'][1]='C. Navy';$c['rows'][0]['v'][8]='Needs Review';$mapping=['id'=>'approved','scope_key'=>Ekwl\rcScope('273099','completed','C. Navy'),'ewo'=>'273099','source_name'=>'completed','from_color'=>'C. Navy','to_color'=>'Black'];$m=cbFixtureModel($c,$s,null,[$mapping]);ok($m['rows'][0][2]==='Black'&&$m['rows'][0][14]==='1000'&&$m['evidence'][0]['completed_source']['rows'][0]['v'][1]==='C. Navy','Explicit Completed approval, immutable raw color and correct detail match');$m=cbFixtureModel($c,$s);ok($m['rows'][0][12]==='—'&&$m['evidence'][0]['pair']==='','No unapproved fuzzy matching or contribution to validated pair totals');
ok(Ekwl\cbFloorRatio('2.999999999999','3')==='0'&&Ekwl\cbMultiply('0.30000000000000004','3')==='0.90000000000000012','Full precision before floor and exact products');ok(Ekwl\cbRatio('0.30000000000000004','3')==='0.1','Only final displayed ratios are rounded');
// Completed issues do not change the original three-source comparison.
$projected=['orderbank'=>['rows'=>[['n'=>2,'v'=>['ewo'=>'273099','color'=>'Black','details'=>null,'construction'=>null,'composition'=>null]]]],'completed'=>['rows'=>[['n'=>2,'v'=>Ekwl\rcProjection('completed',$c['rows'][0]['v'])]]]];$identity=Ekwl\rcContext($projected,[],true);$issues=Ekwl\rcCompletedIssues($projected,$identity);ok(count($issues)===1&&$issues[0]['editable'][0]['source']==='completed','Completed has a separate review/approval path');
echo "PASS Completed primary quantities, exact rational estimates, limiting-fabric capacity, duplicates/missing/conflicts, source provenance and explicit source-scoped approvals\n";

// Strict pair isolation: same EWO/different color and same color/different EWO.
$c=completedFixture();$c['rows'][]=['n'=>3,'v'=>['273099','Blue','2000','100','40','60','40','Short','Exact Match','Running']];$c['rows'][]=['n'=>4,'v'=>['273100','Black','10000','2000','4000','-2000','200','Excess','Exact Match','Running']];
$x=fixture();$blue=$x['cutting']['rows'][1];$blue['n']=5;$blue['v'][6]='Blue';$blue['v'][9]='1000';$other=$blue;$other['n']=6;$other['v'][3]='273100';$other['v'][6]='Black';$x['cutting']['rows'][]=$blue;$x['cutting']['rows'][]=$other;
$bank=['rows'=>[['n'=>2,'v'=>['ewo'=>'273099','color'=>'Black','order_qty'=>'5000','buyer'=>'Buyer Black']],['n'=>3,'v'=>['ewo'=>'273099','color'=>'Blue','order_qty'=>'2000','buyer'=>'Buyer Blue']],['n'=>4,'v'=>['ewo'=>'273100','color'=>'Black','order_qty'=>'10000','buyer'=>'Other EWO']]]];
$m=cbFixtureModel($c,$x,$bank);$by=[];foreach($m['rows']as $r)$by[$r[0].'|'.$r[2]]=$r;
ok(count($by)===3&&$by['273099|Black'][12]==='200'&&$by['273099|Blue'][12]==='-10'&&$by['273100|Black'][12]==='3800','Stock strictly isolated by BOTH EWO and Color');ok($by['273099|Blue'][1]==='Buyer Blue'&&$by['273100|Black'][1]==='Other EWO','Buyer and order references use the same exact pair');
$c['rows'][1]['v'][1]='Blue-ish';$m=cbFixtureModel($c,$x,$bank);ok($m['rows'][1][8]==='—'&&$m['rows'][1][12]==='—','A similar color never borrows another color cutting');
$c=completedFixture();$c['rows'][0]['v'][1]='C. Navy';$c['rows'][]=['n'=>3,'v'=>['273100','C. Navy','10000','2000','4000','-2000','200','Excess','Exact Match','Running']];$m=cbFixtureModel($c,$x,$bank,[$mapping]);ok($m['rows'][0][2]==='Black'&&$m['rows'][1][2]==='C. Navy'&&$m['rows'][1][12]==='—','Approved color mapping cannot escape its EWO scope');
echo "PASS strict EWO + Color joins for quantities, cutting, buyer, estimates, fuzzy rejection and mapping isolation across EWOs\n";
