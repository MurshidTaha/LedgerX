import {EXPENSE_CATEGORIES,CURRENCIES,parseMoney,csvParse,autoMap,prepareImport,transaction,monthKey,previousMonth,summary,budgetProgress,csvExport,demoData,restoreWorkspace,suggestCategory} from "./ledger.js";
const el=id=>document.getElementById(id);
const STORE="ledgerx-v1",blank=()=>({currency:"USD",transactions:[],budgets:{}});
let data;
try{const saved=JSON.parse(localStorage.getItem(STORE));data=saved?{active:saved.active==="personal"?"personal":"sample",sample:restoreWorkspace(saved.sample),personal:restoreWorkspace(saved.personal)}:null;}catch{data=null;}
data??={active:"sample",sample:demoData(),personal:blank()};
let view="overview",month=monthKey(),filters={search:"",type:"all",category:"all"},editing=null,editingBudget=null,importState=null;
const workspace=()=>data[data.active];
const save=()=>{try{localStorage.setItem(STORE,JSON.stringify(data));}catch{toast("Browser storage is full. Download a backup to preserve your ledger.");}};
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,action,cls="secondary")=>{const b=node("button",text,cls);b.onclick=action;return b;};
const currency=value=>new Intl.NumberFormat(undefined,{style:"currency",currency:workspace().currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);
const signed=(t)=>t.type==="transfer"?currency(t.amount):(t.type==="income"?"+":"−")+currency(t.amount);
const labelMonth=value=>new Date(value+"-01T12:00:00").toLocaleDateString(undefined,{month:"short",year:"numeric"});
const dateLabel=value=>new Date(value+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
const section=(title,subtitle,action)=>{const head=node("div",undefined,"section-head"),left=node("div");left.append(node("h2",title));if(subtitle)left.append(node("p",subtitle));head.append(left);if(action)head.append(action);return head;};
const card=()=>node("section",undefined,"card");
let toastTimer;
function toast(message){el("toast").textContent=message;el("toast").hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el("toast").hidden=true,4000);}
function selectOptions(select,choices,value){select.replaceChildren();for(const [v,label] of choices){const option=node("option",label);option.value=v;select.append(option);}select.value=value??choices[0]?.[0]??"";}
function show(next){view=next;render();}
function switchWorkspace(){data.active=data.active==="sample"?"personal":"sample";filters={search:"",type:"all",category:"all"};importState=null;month=monthKey();save();render();}
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=node("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function render(){
  const names={overview:["Monthly overview","Your income, spending and budget performance in one place."],transactions:["Transactions","Review, categorize and reconcile your ledger."],budgets:["Monthly budgets","Set spending limits and see where your money is going."],import:["Import statement","Bring a CSV bank statement into your ledger and review it before saving."],settings:["Settings & backup","Manage your local workspace and keep a portable copy of your records."]};
  el("title").textContent=names[view][0];el("subtitle").textContent=names[view][1];el("crumb").textContent={overview:"Overview",transactions:"Transactions",budgets:"Budgets",import:"Import",settings:"Settings"}[view];
  el("workspace-label").textContent=data.active==="sample"?"Sample workspace":"Personal workspace";el("workspace-switch").textContent=data.active==="sample"?"Switch to personal":"Switch to sample";el("sample-notice").hidden=data.active!=="sample";
  el("month").value=month;el("month-box").hidden=["import","settings"].includes(view);
  for(const b of el("nav").querySelectorAll("button"))b.classList.toggle("active",b.dataset.view===view);
  el("view").replaceChildren();
  ({overview:renderOverview,transactions:renderTransactions,budgets:renderBudgets,import:renderImport,settings:renderSettings}[view])();
}
function metric(label,value,icon,detail,cls=""){
  const box=node("article",undefined,"card metric");
  const top=node("div",undefined,"metric-header");top.append(node("span",label),node("span",icon,"metric-icon"));
  box.append(top,node("strong",value,cls),node("small",detail));return box;
}
function delta(current,prior){if(!prior)return "No previous-month baseline";const value=(current-prior)*100/prior;return (value>=0?"+":"")+value.toFixed(1)+"% vs previous month";}
function chart(){
  const panel=card();panel.append(section("Cash flow","Income and expenses over the last six months."));
  const months=[];let cursor=month;for(let i=0;i<6;i++){months.unshift(cursor);cursor=previousMonth(cursor);}
  const entries=months.map(m=>({month:m,...summary(workspace().transactions,m)}));
  const peak=Math.max(1,...entries.flatMap(e=>[e.income,e.expenses]));
  const wrap=node("div",undefined,"chart-wrap"),graph=node("div",undefined,"bar-chart");
  for(const entry of entries){
    const group=node("div",undefined,"bar-group");
    for(const type of ["income","expense"]){const amount=type==="income"?entry.income:entry.expenses,b=node("span",undefined,"bar "+type);b.style.height=amount?Math.max(2,amount/peak*85)+"%":"2px";b.title=labelMonth(entry.month)+" "+type+": "+currency(amount);b.setAttribute("aria-label",b.title);group.append(b);}
    group.append(node("span",labelMonth(entry.month).split(" ")[0],"bar-label"));graph.append(group);
  }
  const legend=node("div",undefined,"legend");
  for(const [name,color] of [["Income","#40876b"],["Expenses","#c0d9c2"]]){const item=node("span"),sw=node("i",undefined,"swatch");sw.style.background=color;item.append(sw,node("span",name));legend.append(item);}
  wrap.append(graph,legend);panel.append(wrap);return panel;
}
const COLORS=["#286c54","#70a58a","#a2bfa2","#d1bd91","#b28a6f","#8d9a9c","#557e83","#a9c9cb","#859d70","#c89185","#b8b8aa"];
function spending(stats){
  const panel=card();panel.append(section("Spending breakdown","Expenses grouped by category."));
  if(!stats.expenses){panel.append(node("p","No expenses this month.","empty"));return panel;}
  const pairs=Object.entries(stats.categories).sort((a,b)=>b[1]-a[1]),row=node("div",undefined,"donut-row"),donut=node("div",undefined,"donut"),inside=node("div",undefined,"donut-inner");
  let current=0;const stops=pairs.map(([_,amount],i)=>{const start=current;current+=amount/stats.expenses*100;return COLORS[i%COLORS.length]+" "+start+"% "+current+"%";});
  donut.style.background="conic-gradient("+stops.join(",")+")";inside.append(node("small","Spent"),node("b",currency(stats.expenses)));donut.append(inside);
  const list=node("div",undefined,"category-list");
  for(const [i,[category,amount]] of pairs.entries()){const line=node("div",undefined,"category-line"),item=node("span"),sw=node("i",undefined,"swatch");sw.style.background=COLORS[i%COLORS.length];item.append(sw,node("span",category));line.append(item,node("b",currency(amount)));list.append(line);}
  row.append(donut,list);panel.append(row);return panel;
}
function transactionTable(entries,compact=false){
  const wrap=node("div",undefined,"table-wrap"),table=node("table",undefined,"table"),head=node("thead"),heading=node("tr");
  for(const text of ["Description","Date","Category","Amount",...(compact?[]:[""])]){
    const th=node("th",text,text==="Amount"?"amount":"");heading.append(th);
  }
  head.append(heading);const body=node("tbody");
  for(const t of entries){const tr=node("tr"),desc=node("td",undefined,"description");
    desc.append(node("span",t.description));if(t.notes&&!compact)desc.append(node("small",t.notes));
    const date=node("td",dateLabel(t.date)),category=node("td");category.append(node("span",t.category,"pill "+t.type));
    const amount=node("td",signed(t),"amount "+(t.type==="income"?"positive":t.type==="expense"?"negative":""));
    tr.append(desc,date,category,amount);
    if(!compact){const cell=node("td");cell.append(button("Edit",()=>openTransaction(t),"link-button"));tr.append(cell);}body.append(tr);
  }
  table.append(head,body);wrap.append(table);return wrap;
}
function monthlyEntries(){return workspace().transactions.filter(t=>t.date.startsWith(month+"-")).sort((a,b)=>b.date.localeCompare(a.date));}
function budgetRow(b){
  const entry=node("div",undefined,"budget-row"),top=node("div",undefined,"budget-top");
  top.append(node("span",b.category),node("span",currency(b.spent)+" / "+currency(b.limit)));
  const progress=node("div",undefined,"progress"+(b.remaining<0?" over":"")),fill=node("span");fill.style.width=Math.min(100,b.spent/b.limit*100)+"%";progress.append(fill);
  entry.append(top,progress,node("small",b.remaining<0?currency(-b.remaining)+" over budget":currency(b.remaining)+" remaining"));return entry;
}
function renderOverview(){
  const ws=workspace(),stats=summary(ws.transactions,month),prior=summary(ws.transactions,previousMonth(month));
  const metrics=node("div",undefined,"grid metrics");
  metrics.append(metric("Income",currency(stats.income),"↗",delta(stats.income,prior.income),"positive"),metric("Expenses",currency(stats.expenses),"↘",delta(stats.expenses,prior.expenses)),metric("Net cash flow",currency(stats.net),"⇄","Income minus expenses",stats.net<0?"negative":"positive"),metric("Savings rate",stats.savingsRate===null?"—":stats.savingsRate.toFixed(1)+"%","◉","Net cash flow / income"));
  const charts=node("div",undefined,"grid charts");charts.append(chart(),spending(stats));
  const bottom=node("div",undefined,"grid bottom-grid"),recent=card(),budgets=card();
  recent.append(section("Recent transactions","Latest entries this month.",button("View all",()=>show("transactions"),"link-button")));
  const entries=monthlyEntries();recent.append(entries.length?transactionTable(entries.slice(0,5),true):node("p","No transactions yet. Add one or import a statement.","empty"));
  budgets.append(section("Budget snapshot","Monthly category limits.",button("Manage",()=>show("budgets"),"link-button")));
  const list=node("div",undefined,"budget-list"),progress=budgetProgress(ws.transactions,ws.budgets,month);
  for(const b of progress.slice(0,4))list.append(budgetRow(b));if(!progress.length)list.append(node("p","No budgets set for this month.","empty"));
  budgets.append(list);bottom.append(recent,budgets);el("view").append(metrics,charts,bottom);
}
function filtered(){
  const search=filters.search.trim().toLowerCase();
  return monthlyEntries().filter(t=>(filters.type==="all"||t.type===filters.type)&&(filters.category==="all"||t.category===filters.category)&&(!search||(t.description+" "+t.notes+" "+t.category).toLowerCase().includes(search)));
}
function renderTransactions(){
  const panel=card(),bar=node("div",undefined,"filter-row");
  const search=node("input");search.placeholder="Search transactions";search.value=filters.search;search.setAttribute("aria-label","Search transactions");
  const type=node("select");type.setAttribute("aria-label","Filter type");selectOptions(type,[["all","All types"],["income","Income"],["expense","Expense"],["transfer","Transfer"]],filters.type);
  const category=node("select");category.setAttribute("aria-label","Filter category");selectOptions(category,[["all","All categories"],...EXPENSE_CATEGORIES.concat(["Salary","Freelance","Interest","Transfer"]).map(c=>[c,c])],filters.category);
  const results=node("div"),count=node("p");
  function update(){const entries=filtered();count.textContent=entries.length+" transactions in "+labelMonth(month);results.replaceChildren(entries.length?transactionTable(entries):node("p","No transactions match the selected filters.","empty"));}
  search.oninput=()=>{filters.search=search.value;update();};type.onchange=()=>{filters.type=type.value;update();};category.onchange=()=>{filters.category=category.value;update();};
  bar.append(search,type,category,button("Export CSV",()=>download("ledgerx-"+month+".csv",csvExport(filtered()),"text/csv")));
  panel.append(section("Transaction journal","Edit a record to update its category or details."),bar,count,results);el("view").append(panel);update();
}
function categoryOptions(type){return type==="expense"?EXPENSE_CATEGORIES:type==="income"?["Salary","Freelance","Interest","Other"]:["Transfer"];}
function updateTxCategory(value){selectOptions(el("tx-category"),categoryOptions(el("tx-type").value).map(c=>[c,c]),value);}
function openTransaction(t=null){
  editing=t?.id||null;el("transaction-heading").textContent=t?"Edit transaction":"Add transaction";el("tx-error").textContent="";
  el("tx-type").value=t?.type||"expense";el("tx-date").value=t?.date||month+"-"+(month===monthKey()?String(new Date().getDate()).padStart(2,"0"):"01");
  el("tx-description").value=t?.description||"";el("tx-amount").value=t?(t.amount/100).toFixed(2):"";el("tx-notes").value=t?.notes||"";
  updateTxCategory(t?.category||"Other");el("delete-transaction").hidden=!t;el("transaction-dialog").showModal();
}
el("tx-type").onchange=()=>updateTxCategory(suggestCategory(el("tx-description").value,el("tx-type").value));
el("tx-description").onchange=()=>{if(!editing)updateTxCategory(suggestCategory(el("tx-description").value,el("tx-type").value));};
el("transaction-form").onsubmit=e=>{e.preventDefault();try{
  const t=transaction({id:editing,date:el("tx-date").value,description:el("tx-description").value,amount:parseMoney(el("tx-amount").value),type:el("tx-type").value,category:el("tx-category").value,notes:el("tx-notes").value});
  const ws=workspace();if(editing)ws.transactions=ws.transactions.map(old=>old.id===editing?t:old);else{if(ws.transactions.length>=20000)throw Error("Maximum 20,000 transactions per workspace.");ws.transactions.push(t);}
  month=t.date.slice(0,7);save();el("transaction-dialog").close();render();toast("Transaction saved.");
}catch(error){el("tx-error").textContent=error.message;}};
el("delete-transaction").onclick=()=>{if(!editing||!confirm("Delete this transaction?"))return;workspace().transactions=workspace().transactions.filter(t=>t.id!==editing);save();el("transaction-dialog").close();render();toast("Transaction deleted.");};
function renderBudgets(){
  const ws=workspace(),limits=budgetProgress(ws.transactions,ws.budgets,month),total=limits.reduce((a,b)=>a+b.limit,0),spent=limits.reduce((a,b)=>a+b.spent,0);
  const header=card();header.append(section("Budget overview",labelMonth(month),button("+ Set budget",()=>openBudget(),"primary")));
  const metrics=node("div",undefined,"grid metrics");
  metrics.append(metric("Total budget",currency(total),"◉","Configured category limits"),metric("Budgeted spending",currency(spent),"↘","Actual expenses in budgeted categories"),metric("Remaining",currency(total-spent),"✓","Combined category balance",total-spent<0?"negative":"positive"),metric("Over budget",String(limits.filter(x=>x.remaining<0).length),"!","Categories exceeding their limit"));
  el("view").append(metrics,header);
  const grid=node("div",undefined,"grid budget-grid");grid.style.marginTop="16px";
  for(const b of limits){const panel=node("article",undefined,"card budget-card"),top=node("div",undefined,"section-head");top.append(node("h3",b.category),node("span",b.remaining<0?"Over budget":"On track","pill"));panel.append(top,node("strong",currency(b.limit)),budgetRow(b),button("Edit budget",()=>openBudget(b.category),"secondary"));grid.append(panel);}
  if(!limits.length)header.append(node("p","Set a category budget to start tracking your spending.","empty"));
  el("view").append(grid);
}
function openBudget(category=null){
  editingBudget=category;el("budget-heading").textContent=category?"Edit monthly budget":"Set monthly budget";el("budget-error").textContent="";
  selectOptions(el("budget-category"),EXPENSE_CATEGORIES.map(c=>[c,c]),category||"Groceries");el("budget-category").disabled=!!category;
  el("budget-amount").value=category?(workspace().budgets[month][category]/100).toFixed(2):"";
  el("delete-budget").hidden=!category;el("budget-dialog").showModal();
}
el("budget-form").onsubmit=e=>{e.preventDefault();try{const amount=parseMoney(el("budget-amount").value);if(amount<=0)throw Error("Enter a positive monthly limit.");workspace().budgets[month]??={};workspace().budgets[month][el("budget-category").value]=amount;save();el("budget-dialog").close();render();toast("Budget saved.");}catch(error){el("budget-error").textContent=error.message;}};
el("delete-budget").onclick=()=>{if(editingBudget){delete workspace().budgets[month][editingBudget];save();el("budget-dialog").close();render();toast("Budget removed.");}};
function renderImport(){
  const area=el("view"),grid=node("div",undefined,"grid import-grid"),upload=card(),guide=card();
  upload.append(section("Choose statement","CSV files up to 5 MB."));const zone=node("div",undefined,"upload-zone");
  zone.append(node("strong",importState?.name||"Upload your CSV"),node("p","Select a file exported from a bank, wallet, or spreadsheet."),button("Choose file",()=>el("csv-file").click(),"primary"));upload.append(zone);
  guide.append(section("Supported formats","Review the imported rows before adding them."),node("p","Use a date and description column with either signed amounts or two separate debit and credit columns. You can map the columns in the next step."),node("div",undefined,"rule"));
  const example=button("Download sample CSV",()=>download("ledgerx-sample.csv","Date,Description,Amount\r\n"+month+"-01,Payroll,2500.00\r\n"+month+"-02,Supermarket,-48.25\r\n"+month+"-03,Metro pass,-20.00\r\n","text/csv"));example.style.marginTop="18px";guide.append(example);grid.append(upload,guide);area.append(grid);
  if(!importState)return;
  const mappingPanel=card();mappingPanel.append(section("Map statement columns","Choose how the file should be interpreted."));const fields=node("div",undefined,"mapping-grid"),map=importState.mapping;
  const options=[["","Select column"],...importState.parsed.headers.map(h=>[h,h])];
  function field(label,key,choices){const labelEl=node("label",label),select=node("select");select.setAttribute("aria-label",label);selectOptions(select,choices,map[key]);select.onchange=()=>{map[key]=select.value;renderImportPreview(preview);if(key==="mode")render();};labelEl.append(select);fields.append(labelEl);}
  field("Date column","date",options);field("Description column","description",options);field("Amount format","mode",[["signed","Signed amount"],["split","Debit and credit columns"]]);
  if(map.mode==="signed"){field("Amount column","amount",options);field("Sign convention","sign",[["negative-expense","Negative is expense"],["positive-expense","Positive is expense"]]);}
  else{field("Debit column","debit",options);field("Credit column","credit",options);}
  field("Date format","format",[["iso","YYYY-MM-DD"],["mdy","MM/DD/YYYY"],["dmy","DD/MM/YYYY"]]);field("Category (optional)","category",options);field("Type (optional)","type",options);
  mappingPanel.append(fields);area.append(mappingPanel);
  const preview=card();preview.style.marginTop="16px";area.append(preview);renderImportPreview(preview);
}
function renderImportPreview(panel){
  if(!importState)return;panel.replaceChildren();panel.append(section("Preview import","Review suggested categories; edit entries after import."));
  let result;
  try{result=prepareImport(importState.parsed,importState.mapping,workspace().transactions);}catch(error){panel.append(node("p",error.message,"error"));return;}
  const stats=node("div",undefined,"import-stats");
  for(const [label,count] of [["Ready to import",result.accepted.length],["Duplicates skipped",result.duplicates.length],["Invalid rows",result.errors.length]]){const box=node("div",undefined,"import-count");box.append(node("b",String(count)),node("span",label));stats.append(box);}panel.append(stats);
  if(result.errors.length){const errors=node("div",undefined,"error-list");for(const error of result.errors)errors.append(node("div","Row "+error.row+": "+error.message));panel.append(errors);}
  if(result.accepted.length){panel.append(transactionTable(result.accepted.slice(0,10),true));if(result.accepted.length>10)panel.append(node("p","Showing the first 10 of "+result.accepted.length+" ready rows."));
    const commit=button("Import "+result.accepted.length+" transactions",()=>{const fresh=prepareImport(importState.parsed,importState.mapping,workspace().transactions);if(!fresh.accepted.length){toast("No new transactions to import.");return;}if(workspace().transactions.length+fresh.accepted.length>20000){toast("The workspace limit is 20,000 transactions.");return;}workspace().transactions.push(...fresh.accepted);month=fresh.accepted[0].date.slice(0,7);save();importState=null;show("transactions");toast(fresh.accepted.length+" transactions imported.");},"primary");commit.style.marginTop="15px";panel.append(commit);
  }else panel.append(node("p","No new valid transactions to import.","empty"));
}
el("csv-file").onchange=async()=>{try{const file=el("csv-file").files[0];if(!file)return;if(file.size>5_000_000)throw Error("Maximum file size is 5 MB.");const parsed=csvParse(await file.text());if(parsed.rows.length>20000)throw Error("Maximum 20,000 rows per import.");importState={name:file.name,parsed,mapping:autoMap(parsed.headers)};render();}catch(error){toast(error.message);}finally{el("csv-file").value="";}};
function renderSettings(){
  const stack=node("div",undefined,"settings-stack"),preferences=card(),backup=card(),privacy=card();
  preferences.append(section("Currency display","Choose the currency for this workspace. Values are not converted."));
  const choice=node("select");choice.setAttribute("aria-label","Currency");selectOptions(choice,CURRENCIES.map(c=>[c,c]),workspace().currency);
  choice.onchange=()=>{workspace().currency=choice.value;save();toast("Currency display updated.");};preferences.append(choice);
  backup.append(section("Backup and restore","Export this workspace to a portable JSON file."),node("p","A backup contains transactions, budgets and the selected currency. Keep it in a safe place."));
  const actions=node("div",undefined,"settings-actions");actions.append(button("Download backup",()=>download("ledgerx-"+data.active+"-backup.json",JSON.stringify({version:1,workspace:workspace()},null,2),"application/json"),"primary"),button("Restore backup",()=>el("backup-file").click()));backup.append(actions);
  privacy.append(section("Private local workspace","Your entries stay on this device."),node("p","The sample and personal workspaces are separate. Clearing site data removes the saved ledger, so download a backup before moving browsers."));
  if(data.active==="sample")privacy.append(button("Reset sample data",()=>{if(confirm("Reset only the sample workspace?")){data.sample=demoData();save();render();toast("Sample reset.");}},"secondary"));
  stack.append(preferences,backup,privacy);el("view").append(stack);
}
el("backup-file").onchange=async()=>{try{const file=el("backup-file").files[0];if(!file)return;if(file.size>5_000_000)throw Error("Backup is too large.");const parsed=JSON.parse(await file.text());if(parsed.version!==1)throw Error("Unsupported backup version.");const restored=restoreWorkspace(parsed.workspace);if(!confirm("Replace the current "+data.active+" workspace with this backup?"))return;data[data.active]=restored;save();render();toast("Backup restored.");}catch(error){toast(error.message);}finally{el("backup-file").value="";}};
for(const [dialog,close,cancel] of [["transaction-dialog","close-transaction","cancel-transaction"],["budget-dialog","close-budget","cancel-budget"]]){el(close).onclick=el(cancel).onclick=()=>el(dialog).close();}
el("workspace-switch").onclick=switchWorkspace;el("add").onclick=()=>openTransaction();el("month").onchange=()=>{if(el("month").value){month=el("month").value;render();}};
for(const b of el("nav").querySelectorAll("button"))b.onclick=()=>show(b.dataset.view);
save();render();
