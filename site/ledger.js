const CATEGORIES = ["Housing","Groceries","Transport","Dining","Utilities","Health","Shopping","Entertainment","Education","Travel","Other","Salary","Freelance","Interest","Transfer"];
const EXPENSE_CATEGORIES=CATEGORIES.slice(0,11);
const CURRENCIES=["USD","PKR","EUR","GBP","CAD","AUD","INR","AED"];

function parseMoney(value){
  const source=String(value??"").trim();
  if(!source)throw Error("Amount is required.");
  const negative=source.startsWith("(")&&source.endsWith(")");
  const amountText=(negative?source.slice(1,-1):source).trim().replace(/^[ $€£]+/,"");
  if(amountText.includes(",")&&!/^[+-]?\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(amountText))throw Error("Invalid thousands separator.");
  const raw=amountText.replace(/,/g,"");
  if(!/^[+-]?\d+(\.\d{1,2})?$/.test(raw))throw Error("Use a decimal amount with up to two places.");
  const [whole,decimal=""]=raw.replace(/^[+-]/,"").split(".");
  const amount=Number(whole)*100+Number(decimal.padEnd(2,"0"));
  if(!Number.isSafeInteger(amount)||amount>10_000_000_000)throw Error("Amount is too large.");
  return (negative||raw.startsWith("-"))?-amount:amount;
}
function validDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+"T00:00:00Z");
  return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===value;
}
function parseDate(value,format="iso"){
  let raw=String(value??"").trim();
  if(format==="mdy"||format==="dmy"){
    const parts=raw.split(/[/-]/);
    if(parts.length!==3||!/^\d{4}$/.test(parts[2]))throw Error("Date does not match the selected format.");
    const [a,b,year]=parts;
    raw=year+"-"+(format==="mdy"?a:b).padStart(2,"0")+"-"+(format==="mdy"?b:a).padStart(2,"0");
  }
  if(!validDate(raw))throw Error("Invalid date.");
  return raw;
}
function csvParse(source){
  const text=String(source).replace(/^\uFEFF/,"");
  const output=[];let row=[],cell="",quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}
      else cell+=ch;
    }else if(ch==='"'&&!cell&&!closed){quoted=true;}
    else if(ch===","||ch==="\n"||ch==="\r"){
      row.push(cell);cell="";closed=false;
      if(ch!==","){if(ch==="\r"&&text[i+1]==="\n")i++;if(row.some(x=>x.trim()!==""))output.push(row);row=[];}
    }else{
      if(closed&&ch.trim()!=="")throw Error("Unexpected character after quoted CSV field.");
      if(ch==='"')throw Error("Unexpected quote in CSV field.");
      if(!closed)cell+=ch;
    }
  }
  if(quoted)throw Error("Unclosed quoted CSV field.");
  row.push(cell);if(row.some(x=>x.trim()!==""))output.push(row);
  if(output.length<2)throw Error("The CSV must contain a header and at least one row.");
  const headers=output.shift().map(h=>h.trim());
  if(headers.some(h=>!h)||new Set(headers).size!==headers.length)throw Error("CSV headers must be nonempty and unique.");
  return {headers,rows:output};
}
function suggestCategory(description,type){
  if(type==="transfer")return "Transfer";
  const text=description.toLowerCase();
  if(type==="income")return /salary|payroll|wages/.test(text)?"Salary":/interest/.test(text)?"Interest":"Freelance";
  const rules=[["Housing",/rent|mortgage/],["Groceries",/grocery|groceries|supermarket|market|aldi|walmart/],["Transport",/uber|fuel|petrol|metro|train|parking|bus/],["Dining",/coffee|cafe|restaurant|pizza|dining/],["Utilities",/electric|utility|utilities|internet|water|phone/],["Health",/pharmacy|doctor|clinic|hospital/],["Shopping",/amazon|clothing|mall|store/],["Entertainment",/netflix|spotify|cinema|movie/],["Education",/course|tuition|book/],["Travel",/hotel|flight|airline/]];
  return rules.find(([,pattern])=>pattern.test(text))?.[0]||"Other";
}
function transaction({id,date,description,amount,type,category,notes=""}){
  if(!validDate(date))throw Error("Invalid transaction date.");
  description=String(description??"").trim();
  if(!description||description.length>160)throw Error("Enter a description of 1–160 characters.");
  if(!Number.isSafeInteger(amount)||amount<=0||amount>10_000_000_000)throw Error("Enter a positive amount.");
  if(!["income","expense","transfer"].includes(type))throw Error("Invalid transaction type.");
  const allowed=type==="expense"?EXPENSE_CATEGORIES:type==="income"?["Salary","Freelance","Interest","Other"]:["Transfer"];
  if(!allowed.includes(category))throw Error("Invalid category for this transaction type.");
  if(id!==undefined&&id!==null&&(typeof id!=="string"||!id||id.length>100))throw Error("Invalid transaction identifier.");
  return {id:id||crypto.randomUUID(),date,description,amount,type,category,notes:String(notes).slice(0,500)};
}
function autoMap(headers){
  const key=pattern=>headers.find(h=>pattern.test(h.toLowerCase().replace(/[_-]/g," ")))||"";
  return {date:key(/^(date|transaction date|posted date|value date)$/),description:key(/^(description|merchant|payee|details|narration|transaction description)$/),amount:key(/^(amount|transaction amount|net amount)$/),debit:key(/^(debit|withdrawal|withdrawals|money out)$/),credit:key(/^(credit|deposit|deposits|money in)$/),category:key(/^category$/),type:key(/^type$/),format:"iso",sign:"negative-expense",mode:key(/^(amount|transaction amount|net amount)$/)?"signed":"split"};
}
function fingerprint(t){return [t.date,t.description.trim().toLowerCase().replace(/\s+/g," "),t.amount,t.type].join("\u001f");}
function prepareImport(parsed,mapping,existing=[]){
  const index=column=>parsed.headers.indexOf(column);
  if(index(mapping.date)<0||index(mapping.description)<0)throw Error("Map the date and description columns.");
  if(mapping.mode==="signed"&&index(mapping.amount)<0)throw Error("Map the amount column.");
  if(mapping.mode==="split"&&(index(mapping.debit)<0||index(mapping.credit)<0||mapping.debit===mapping.credit))throw Error("Map separate debit and credit columns.");
  const counts=new Map(),seen=new Map();
  for(const t of existing)counts.set(fingerprint(t),(counts.get(fingerprint(t))||0)+1);
  const accepted=[],duplicates=[],errors=[];
  for(const [i,row] of parsed.rows.entries()){
    try{
      if(row.length!==parsed.headers.length)throw Error("Unexpected number of columns.");
      const get=column=>row[index(column)]??"";
      const date=parseDate(get(mapping.date),mapping.format),description=get(mapping.description);
      let amount,type;
      if(mapping.mode==="split"){
        const debit=get(mapping.debit).trim()?parseMoney(get(mapping.debit)):0;
        const credit=get(mapping.credit).trim()?parseMoney(get(mapping.credit)):0;
        if(debit<0||credit<0||(!debit&&!credit)||(debit&&credit))throw Error("Exactly one positive debit or credit is required.");
        amount=debit||credit;type=debit?"expense":"income";
      }else{
        const signed=parseMoney(get(mapping.amount));if(!signed)throw Error("Zero-amount row.");
        amount=Math.abs(signed);type=(mapping.sign==="negative-expense"?signed<0:signed>0)?"expense":"income";
      }
      const explicit=get(mapping.type).trim().toLowerCase();
      if(["income","expense","transfer"].includes(explicit))type=explicit;
      const supplied=get(mapping.category).trim();
      const allowed=type==="expense"?EXPENSE_CATEGORIES:type==="income"?["Salary","Freelance","Interest","Other"]:["Transfer"];
      const category=allowed.includes(supplied)?supplied:suggestCategory(description,type);
      const t=transaction({date,description,amount,type,category});
      const key=fingerprint(t),occurrence=(seen.get(key)||0)+1;seen.set(key,occurrence);
      if(occurrence<=(counts.get(key)||0))duplicates.push(t);else accepted.push(t);
    }catch(error){errors.push({row:i+2,message:error.message});}
  }
  return {accepted,duplicates,errors};
}
function monthKey(date=new Date()){
  return String(date.getFullYear())+"-"+String(date.getMonth()+1).padStart(2,"0");
}
function previousMonth(month){
  const [year,m]=month.split("-").map(Number);
  return monthKey(new Date(year,m-2,1));
}
function summary(transactions,month){
  const selected=transactions.filter(t=>t.date.startsWith(month+"-"));
  let income=0,expenses=0;const categories={},days={};
  for(const t of selected){
    if(t.type==="transfer")continue;
    const day=Number(t.date.slice(8));
    days[day]??={income:0,expenses:0};
    if(t.type==="income"){income+=t.amount;days[day].income+=t.amount;}
    else{expenses+=t.amount;days[day].expenses+=t.amount;categories[t.category]=(categories[t.category]||0)+t.amount;}
  }
  return {income,expenses,net:income-expenses,savingsRate:income?Math.round((income-expenses)*1000/income)/10:null,categories,days,count:selected.length};
}
function budgetProgress(transactions,budgets,month){
  const stats=summary(transactions,month);
  return Object.entries(budgets[month]||{}).filter(([category,limit])=>EXPENSE_CATEGORIES.includes(category)&&Number.isSafeInteger(limit)&&limit>0)
    .map(([category,limit])=>({category,limit,spent:stats.categories[category]||0,remaining:limit-(stats.categories[category]||0)}));
}
function csvExport(transactions){
  const escape=value=>{const s=String(value??"");return '"'+(/^[=+@-]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';};
  return ["date,description,amount,type,category,notes",...transactions.map(t=>[escape(t.date),escape(t.description),(t.type==="expense"?-t.amount:t.amount)/100,escape(t.type),escape(t.category),escape(t.notes)].join(","))].join("\r\n");
}
function demoData(month=monthKey()){
  const prior=previousMonth(month);
  const entries=[
    [prior,1,"Monthly salary",420000,"income","Salary"],[prior,2,"Apartment rent",115000,"expense","Housing"],[prior,4,"Fresh Market",14600,"expense","Groceries"],[prior,6,"Electric bill",7800,"expense","Utilities"],[prior,10,"Metro pass",5500,"expense","Transport"],[prior,12,"Cafe lunch",4200,"expense","Dining"],[prior,14,"Grocery market",12800,"expense","Groceries"],[prior,22,"Online store",19900,"expense","Shopping"],
    [month,1,"Monthly salary",450000,"income","Salary"],[month,2,"Apartment rent",115000,"expense","Housing"],[month,3,"Fresh Market",6800,"expense","Groceries"],[month,4,"Metro pass",5500,"expense","Transport"],[month,5,"Internet bill",6200,"expense","Utilities"],[month,6,"Cafe and lunch",3600,"expense","Dining"],[month,7,"Freelance invoice",65000,"income","Freelance"],[month,8,"Grocery supermarket",9200,"expense","Groceries"],[month,10,"Book store",3500,"expense","Education"],[month,11,"Dining out",5800,"expense","Dining"],[month,12,"Electric bill",7800,"expense","Utilities"],[month,13,"Clothing store",13500,"expense","Shopping"],[month,14,"Pharmacy",4800,"expense","Health"],[month,15,"Savings transfer",30000,"transfer","Transfer"],[month,17,"Grocery market",12600,"expense","Groceries"],[month,18,"Streaming subscription",1599,"expense","Entertainment"],[month,20,"Fuel station",7200,"expense","Transport"],[month,21,"Restaurant",6400,"expense","Dining"],[month,23,"Fresh Market",9500,"expense","Groceries"]
  ];
  return {currency:"USD",transactions:entries.map(([m,d,description,amount,type,category])=>transaction({date:m+"-"+String(d).padStart(2,"0"),description,amount,type,category})),budgets:{[month]:{Housing:120000,Groceries:45000,Dining:18000,Transport:15000,Shopping:12000,Utilities:16000}}};
}
function restoreWorkspace(data){
  if(!data||!CURRENCIES.includes(data.currency)||!Array.isArray(data.transactions)||data.transactions.length>20000||!data.budgets||typeof data.budgets!=="object")throw Error("Invalid LedgerX backup.");
  const transactions=data.transactions.map(item=>transaction(item)),ids=new Set(transactions.map(t=>t.id));
  if(ids.size!==transactions.length)throw Error("Backup contains duplicate IDs.");
  const budgets={};
  for(const [month,values] of Object.entries(data.budgets)){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||typeof values!=="object"||!values)throw Error("Invalid budget month.");
    budgets[month]={};for(const [category,limit] of Object.entries(values)){if(!EXPENSE_CATEGORIES.includes(category)||!Number.isSafeInteger(limit)||limit<=0||limit>10_000_000_000)throw Error("Invalid budget amount.");budgets[month][category]=limit;}
  }
  return {currency:data.currency,transactions,budgets};
}
export {CATEGORIES,EXPENSE_CATEGORIES,CURRENCIES,parseMoney,parseDate,validDate,csvParse,suggestCategory,transaction,autoMap,prepareImport,monthKey,previousMonth,summary,budgetProgress,csvExport,demoData,restoreWorkspace};
