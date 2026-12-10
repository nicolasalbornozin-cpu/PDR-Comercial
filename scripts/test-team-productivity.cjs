const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,f);
const {teamProductivityRows}=require('../src/utils/teamProductivity.ts');
const {activeSellerSalesDetail,teamProductivity}=require('../src/utils/teamOverview.ts');
const {parseIndividualSheet}=require('../src/services/individualSheetParser.ts');
const worker=(id,supervisorId,salesManagerId,active=true)=>({id,name:id,role:'seller',supervisorId,salesManagerId,active,employmentStatus:active?'active':'vacation'});
const data={profiles:[worker('a','c1','j1'),worker('b','c1','j1'),worker('c','c2','j1'),worker('d','c3','j2'),worker('e','c1','j1',false)],latestByUser:{a:{productivity:0},b:{productivity:1.5},c:{}}};
assert.deepEqual(teamProductivityRows(data,{id:'c1',role:'coordinator'}).map(r=>r.person.id),['b','a']);
assert.deepEqual(teamProductivityRows(data,{id:'j1',role:'sales_manager'}).map(r=>r.person.id),['b','a','c']);
assert.equal(teamProductivityRows(data,{id:'c1',role:'seller'}).length,0);
assert.equal(teamProductivityRows(data,{id:'admin',role:'admin'}).length,4);
assert.equal(teamProductivityRows(data,{id:'commercial',role:'commercial_manager'}).length,4);
assert.equal(teamProductivityRows(data,{id:'director',role:'sales_director'}).length,4);
assert.equal(teamProductivityRows(data,{id:'j1',role:'sales_manager'})[2].metric.productivity,undefined);
const coordinator=(id,salesManagerId,active=true)=>({id,salesManagerId,active,role:'coordinator',employmentStatus:active?'active':'inactive'});
const example={profiles:[coordinator('c1','j1'),coordinator('c2','j1'),coordinator('missing','j1'),coordinator('other','j2'),coordinator('old','j1',false)],
 latestByUser:{
  c1:{teamAverageHeadcount:10,teamSellersWithSales:7,teamValidSales:12},
  c2:{teamAverageHeadcount:20,teamSellersWithSales:0,teamValidSales:0},
  other:{teamAverageHeadcount:8,teamSellersWithSales:4,teamValidSales:8},
  old:{teamAverageHeadcount:20,teamSellersWithSales:20,teamValidSales:50},
 }};
assert.deepEqual(teamProductivity(example,'c1'),{activation:'70%',sales:'1,2',coverage:undefined});
assert.deepEqual(teamProductivity(example,'j1'),{activation:'23%',sales:'0,4',coverage:'2 de 3 equipos con datos'});
const currentTeam=Array.from({length:13},(_,i)=>worker(String(i),'c1','j1'));
const currentSales=Object.fromEntries(currentTeam.map((person,index)=>[person.id,{commercialMonthZeroSales:index>=11}]));
assert.equal(activeSellerSalesDetail(currentTeam,currentSales),'11 de 13 ejecutivos con ventas');
assert.equal(activeSellerSalesDetail(currentTeam,{}),undefined);
assert.equal(activeSellerSalesDetail(currentTeam,{0:{commercialMonthZeroSales:true}}),'0 de 13 ejecutivos con ventas · 12 sin dato');
assert.equal(teamProductivity({...example,latestByUser:{c1:{teamAverageHeadcount:13.5,teamSellersWithSales:11,teamValidSales:19}}},'c1').activation,'81%');
assert.equal(teamProductivity(example,'c2').activation,'0%');
assert.equal(teamProductivity(example,'missing').activation,'Sin dato');
const withUnitTotals={
 profiles:[...example.profiles,{id:'j1',role:'sales_manager',active:true,employmentStatus:'active'},
  {id:'j2',role:'sales_manager',active:true,employmentStatus:'active'}],
 latestByUser:{...example.latestByUser,j1:{teamAverageHeadcount:38,teamSellersWithSales:9,teamValidSales:15},
  j2:{teamAverageHeadcount:8,teamSellersWithSales:4,teamValidSales:8}},
};
assert.deepEqual(teamProductivity(withUnitTotals,'j1'),{activation:'24%',sales:'0,39',coverage:undefined});
assert.deepEqual(teamProductivity(withUnitTotals),{activation:'28%',sales:'0,5',coverage:undefined});
assert.equal(teamProductivity(withUnitTotals,'c1').activation,'70%');

const ws=values=>Object.fromEntries(Object.entries(values).map(([a,v])=>[a,{v}]));
const teams=ws({E7:'Activación mensual',I7:'Ventas por ejecutivo del equipo',R8:'Negocios mes',H8:'2026-11-01',L8:'2026-11-01',
 AD8:'RUT responsable',AG8:'Promedio',AH8:'Vendieron',AI8:'Ventas válidas',
 A9:'Coordinador',B9:'Persona Ejemplo',AD9:'20127679-9',R9:14,H9:0.7,L9:1.2,AG9:10,AH9:7,AI9:12,
 A10:'Coordinador',B10:'Ejemplo sin corte',AD10:'10067025-9',R10:4,H10:'Sin datos',L10:'Sin datos',AG10:'Sin datos',AH10:3,AI10:4,
 A11:'Jefe',B11:'Jefatura Ejemplo',AD11:'12460300-5',R11:25,H11:50});
const Sheets={Equipos:teams,Dashboard:ws({C4:'Corte actual',D4:'2026-12-03',C5:'Mes en curso',D5:'2026-11-01'}),Criterios:ws({B10:5})};
const parse=()=>parseIndividualSheet({Sheets,SheetNames:Object.keys(Sheets)},'production_coordinators');
let parsed=parse();
assert.deepEqual(parsed.errors,[]);
assert.deepEqual(parsed.period,{start:'2026-11-05',end:'2026-12-03'});
assert.deepEqual(parsed.records.map(r=>r.values),[{businesses:14,teamAverageHeadcount:10,teamSellersWithSales:7,teamValidSales:12},{businesses:4},{businesses:25}]);
teams.H9.v=0.8;
parsed=parse();
assert.ok(parsed.errors.some(e=>e.includes('no coincide')));
teams.H9.v=0.7;
Object.assign(Sheets.Dashboard,ws({D4:'2026-12-06',D5:'2026-12-01',F4:'Corte productividad',H4:'2026-12-04'}));
parsed=parse();
assert.deepEqual(parsed.errors,[]);
assert.deepEqual(parsed.period,{start:'2026-11-05',end:'2026-12-04'});
Sheets.Dashboard.H4.v='2026-12-05';
assert.ok(parse().errors.some(e=>e.includes('mes de productividad')));
Object.assign(teams,ws({E7:'Activación por mes comercial',H8:'2026-12-01',AG8:'Dotación promedio al corte',
 AH8:'Vendieron al corte',AI8:'Ventas válidas al corte',H9:0.3,AH9:3,AI9:4,AP9:4}));
parsed=parse();
assert.deepEqual(parsed.errors,[]);
assert.deepEqual(parsed.period,{start:'2026-12-05',end:'2026-12-06'});
assert.deepEqual(parsed.records[0].values,{businesses:14,teamAverageHeadcount:10,teamSellersWithSales:3,teamValidSales:4});
teams.AP9.v=5;
assert.ok(parse().errors.some(e=>e.includes('no coincide')));
Object.assign(teams,ws({D8:'Dotación actual',C9:'Jefatura Ejemplo',D9:10,AP9:4,
 A10:'Coordinador',B10:'Jefatura Ejemplo',C10:'Jefatura Ejemplo',D10:4,AD10:'12460300-5',R10:1,
 H10:0.25,AG10:4,AH10:1,AI10:1,AP10:1,D11:14,R11:5}));
parsed=parse();
assert.deepEqual(parsed.errors,[]);
assert.deepEqual(parsed.records.find(r=>r.role==='sales_manager').values,
 {businesses:5,teamAverageHeadcount:14,teamSellersWithSales:4,teamValidSales:5});
console.log('PASS: team and manager scope, weighted productivity, workbook fields, zero versus missing data, inactive staff excluded.');
