import test from "node:test";
import assert from "node:assert/strict";
import {parseMoney,parseDate,csvParse,autoMap,prepareImport,summary,budgetProgress,transaction,csvExport,restoreWorkspace,demoData} from "../site/ledger.js";
test("money uses exact minor units and rejects malformed amounts",()=>{
 assert.equal(parseMoney("0.10")+parseMoney("0.20"),30);
 assert.equal(parseMoney("(1,234.56)"),-123456);
 assert.throws(()=>parseMoney("10.999"));
});
test("date parsing validates calendar and selected order",()=>{
 assert.equal(parseDate("29/02/2024","dmy"),"2024-02-29");
 assert.throws(()=>parseDate("29/02/2025","dmy"));
});
test("CSV handles quotes and previews repeat imports without discarding true duplicates",()=>{
 const parsed=csvParse('Date,Description,Amount\n2026-12-01,"Market, local",-12.34\n2026-12-01,"Market, local",-12.34\n2026-12-02,Salary,1000');
 const map=autoMap(parsed.headers),first=prepareImport(parsed,map);
 assert.equal(first.accepted.length,3);
 assert.equal(first.accepted[0].amount,1234);
 assert.equal(first.accepted[0].category,"Groceries");
 const second=prepareImport(parsed,map,first.accepted);
 assert.equal(second.accepted.length,0);assert.equal(second.duplicates.length,3);
});
test("split debit credit and invalid row handling",()=>{
 const parsed=csvParse("Date,Description,Debit,Credit\n2026-12-01,Rent,50,\n2026-12-02,Pay,,100\n2026-12-03,Bad,10,20");
 const result=prepareImport(parsed,autoMap(parsed.headers));
 assert.equal(result.accepted.length,2);assert.equal(result.errors.length,1);assert.equal(result.accepted[1].type,"income");
});
test("monthly cash flow excludes transfers, budget uses precise cents",()=>{
 const t=(type,amount,category,date="2026-12-01")=>transaction({date,description:type,amount,type,category});
 const entries=[t("income",10000,"Salary"),t("expense",3000,"Dining"),t("transfer",2000,"Transfer"),t("expense",900,"Dining","2026-11-30")];
 const stats=summary(entries,"2026-12");
 assert.equal(stats.income,10000);assert.equal(stats.expenses,3000);assert.equal(stats.net,7000);assert.equal(stats.savingsRate,70);
 assert.equal(budgetProgress(entries,{"2026-12":{Dining:2500}},"2026-12")[0].remaining,-500);
});
test("CSV backup round trip protects formula values and validates records",()=>{
 const data=demoData("2026-12");const restored=restoreWorkspace(JSON.parse(JSON.stringify(data)));
 assert.equal(restored.transactions.length,data.transactions.length);
 const t=transaction({date:"2026-12-01",description:"=1+1",amount:100,type:"expense",category:"Other"});
 assert.match(csvExport([t]),/"'=1\+1"/);
 assert.throws(()=>restoreWorkspace({...data,currency:"INVALID"}));
});

test("malformed grouping and oversized amounts are rejected",()=>{
 assert.throws(()=>parseMoney("1,2.00"));
 assert.throws(()=>parseMoney("99999999999.00"));
});
test("signed exports can be reimported with category and transfer preserved",()=>{
 const t=transaction({date:"2026-12-01",description:"Savings transfer",amount:2500,type:"transfer",category:"Transfer"});
 const parsed=csvParse(csvExport([t]));
 const result=prepareImport(parsed,autoMap(parsed.headers));
 assert.equal(result.accepted[0].type,"transfer");
 assert.equal(result.accepted[0].amount,2500);
});
