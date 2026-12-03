const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText,f);
const {parseIndividualSheet}=require('../src/services/individualSheetParser.ts');
const {mergeHomeTotals,matchHomeTotal}=require('../src/utils/rankingHomeTotals.ts');
const cell=v=>({v,t:typeof v==='number'?'n':'s'});
const rank=uf=>({D2:cell('Vendedor'),E2:cell('RUT'),F2:cell('UF'),G2:cell('Ventas'),D3:cell('Persona Prueba'),E3:cell('201276799'),F3:cell(uf),G3:cell(1)});
const sheet={...rank(80),AC2:cell('Jefes'),AD3:cell('Bruto'),AE3:cell('Emitido '),AC4:cell('Manuelo Olmedo'),AD4:cell(500),AE4:cell(450),AC9:cell('Coordinadores'),AD10:cell('Bruto'),AE10:cell('Emitido'),AC11:cell('APELLIDO SEGUNDO NOMBRE OTRO'),AD11:cell(200),AE11:cell(100),A1:cell('No enviar datos clientes'),A2:cell('CONTRATO PRIVADO')};
const b={SheetNames:['Ranking anual total','Ranking anual Emitido'],Sheets:{'Ranking anual total':sheet,'Ranking anual Emitido':rank(50)}};
const parse=()=>parseIndividualSheet(b,'ranking_annual',{start:'2026-01-01',end:'2026-12-31'});
let p=parse();assert.deepEqual(p.errors,[]);assert.equal(p.records[0].values.totalUf,80);assert.equal(p.homeTotals.length,2);
assert.deepEqual(p.homeTotals[0].values,{homeAnnualGrossUf:500,homeAnnualEmittedUf:450});assert.ok(!JSON.stringify(p).includes('CONTRATO PRIVADO'));
const workers=[{id:'m',name:'OLMEDO PEÑA MANUEL ANGEL',role:'sales_manager'},{id:'c',name:'APELLIDO SEGUNDO NOMBRE OTRO',role:'coordinator'}];
const merged=mergeHomeTotals([{worker_id:'c',source_row:3,metrics:{totalUf:80,emittedUf:50}}],p.homeTotals,workers);
assert.equal(merged.length,2);assert.deepEqual(merged.find(r=>r.worker_id==='c').metrics,{totalUf:80,emittedUf:50,homeAnnualGrossUf:200,homeAnnualEmittedUf:100,rankingCoordinator:1});
assert.throws(()=>mergeHomeTotals([],p.homeTotals,[...workers,{...workers[0],id:'ambiguous'}]),/única/);
assert.throws(()=>mergeHomeTotals([],p.homeTotals,[]),/única/);
assert.throws(()=>mergeHomeTotals([],[p.homeTotals[0],p.homeTotals[0]],workers),/Dos|dos/);
assert.equal(matchHomeTotal({name:'JHONSON NEIRA GUISSELA MACARENA',role:'coordinator'},[{id:'c',role:'coordinator',name:'JHONSON NEIRA GUISELA MACARENA'}]).length,1);
assert.equal(matchHomeTotal({name:'APELLIDO SEGUNDO NOMBRE OTRO',role:'coordinator'},[{id:'s',role:'seller',name:'APELLIDO SEGUNDO NOMBRE OTRO'}]).length,1);
const director={id:'director',name:'Gabriel De Luca',role:'sales_director'};
assert.equal(matchHomeTotal({name:'Gabriel de Luca',role:'sales_manager'},[director]).length,1);
assert.equal(matchHomeTotal({name:'Benjamín Hernández',role:'sales_manager'},[{id:'commercial',name:'Benjamín Hernández',role:'commercial_manager'}]).length,1);
assert.equal(matchHomeTotal({name:'Persona Admin',role:'sales_manager'},[{id:'admin',name:'Persona Admin',role:'admin'}]).length,0);
assert.throws(()=>mergeHomeTotals([],[{name:'Gabriel De Luca',role:'sales_manager',row:7,values:{homeAnnualGrossUf:1000,homeAnnualEmittedUf:800}}],[director,{...director,id:'ambiguous'}]),/única/);
assert.deepEqual(mergeHomeTotals([],[{name:'Gabriel De Luca',role:'sales_manager',row:7,values:{homeAnnualGrossUf:1000,homeAnnualEmittedUf:800}}],[director])[0].metrics,{homeAnnualGrossUf:1000,homeAnnualEmittedUf:800});
assert.equal(director.role,'sales_director');
sheet.AD4={t:'e',v:42};assert.ok(parse().errors.some(e=>e.includes('Bruto / Emitido')));sheet.AD4=cell(500);
sheet.AD3=cell('Neto');assert.ok(parse().errors.some(e=>e.includes('encabezados')));sheet.AD3=cell('Bruto');
const monthly=parseIndividualSheet({SheetNames:['Ranking mensual','Ranking mensual emitido'],Sheets:{'Ranking mensual':sheet,'Ranking mensual emitido':rank(50)}},'ranking_monthly',{start:'2026-10-01',end:'2026-10-31'});
assert.equal(monthly.homeTotals,undefined);
const adjusted = Object.fromEntries(Object.entries({
  D2:'Vendedor',E2:'RUT',F2:'UF',G2:'Ventas',L2:'Vendedor',M2:'RUT',N2:'UF emitidas',O2:'Ventas',
  D3:'Persona Prueba',E3:'201276799',F3:-50,G3:1,L3:'Persona Prueba',M3:'201276799',N3:-50,O3:1,
  Q3:1,R3:'OLIMPO',S3:-50,R11:'Total neto del período',S11:-50,Q14:1,R14:'Equipo renombrado',S14:-50,AG2:1,AI2:1,
}).map(([key,val])=>[key,cell(val)]));
const adjustedBase = Object.fromEntries(Object.entries({
  AN1:'Fecha de ranking',AP1:'UF numéricas',AQ1:'Emitida',AR1:'Jefe de ventas normalizado',
  AS1:'Coordinador normalizado',AV1:'Operación anulada (TRIO)',
  AN2:'2026-10-12',AP2:100,AQ2:1,AV2:0,AR2:'ETCHEVERRY CARDENAS KARIN ANDREA',AS2:workers[1].name,
  AN3:'2026-10-13',AP3:800,AQ3:1,AV3:1,BV2:workers[1].name,BW2:workers[0].name,
}).map(([key,val])=>[key,cell(val)]));
const discounts = {AC1:cell('Fecha del descuento'),AD1:cell('UF a descontar'),AC2:cell('2026-10-30'),AD2:cell(150),
  AN2:cell(workers[1].name),AO2:cell('ETCHEVERRY CARDENAS KARIN ANDREA'),AC3:cell('2026-11-01'),AD3:cell(900)};
const adjustedSheets = {'Ranking Octubre':adjusted,'BASE ANUAL':adjustedBase,'Anulaciones':discounts};
const adjustedParsed = parseIndividualSheet({SheetNames:Object.keys(adjustedSheets),Sheets:adjustedSheets},
  'ranking_monthly',{start:'2026-10-01',end:'2026-10-31'});
assert.deepEqual(adjustedParsed.errors,[]);
const adjustedMerged = mergeHomeTotals([],adjustedParsed.homeTotals,workers);
assert.deepEqual(adjustedMerged[0].metrics,{homeMonthlyGrossUf:-50,homeMonthlyEmittedUf:-50});
assert.deepEqual(adjustedMerged[1].metrics,{...adjustedMerged[0].metrics,rankingTeamName:'Equipo renombrado'});
const screen=fs.readFileSync('app/(tabs)/ranking.tsx','utf8'),row=fs.readFileSync('src/components/RankingRow.tsx','utf8');
assert.ok(screen.includes('Por ejecutivo')&&screen.includes('Por equipo'));assert.ok(screen.includes("alignItems: 'stretch'"));assert.ok(row.includes("entry.entityType === 'team'"));
console.log('PASS: legacy and net ranking inputs, discounts and team renames, unique identity merge, and no customer data.');
