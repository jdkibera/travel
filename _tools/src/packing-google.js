// The public Web client belongs to the site. Never accept OAuth configuration,
// scopes, destinations or scripts from a trip, workbook, URL or local storage.
const packingGoogleClient='106714652113-7v70nu5ns70b2vpfr0jp4tufsmv47nal.apps.googleusercontent.com';
const packingScope='https://www.googleapis.com/auth/spreadsheets.readonly';

class PackingAccessError extends Error {}

// Google Identity Services runs with page privileges. Trust only the official
// fixed SDK URL, after explicit opt-in. Never send it the sheet ID or rows.
// Load only in response to a request for Google access. Reuse the official
// library, but give every interactive attempt its own callbacks and lifetime.
function googleLibrary(signal) {
  if(window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timer=setTimeout(fail,12000);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort',fail);
      script.onload=script.onerror=null;
    }
    function fail() {
      done();
      script.remove();
      reject(new PackingAccessError('Couldn’t load Google sign-in. Check your connection and try again.'));
    }
    signal.addEventListener('abort',fail,{once:true});
    script.referrerPolicy='origin';
    script.src='https://accounts.google.com/gsi/client';
    script.onload=()=>{ if(window.google?.accounts?.oauth2) { done(); resolve() } else fail() };
    script.onerror=fail;
    document.head.append(script);
  });
}

async function packingAuthorization(signal,select) {
  await googleLibrary(signal);
  signal.throwIfAborted();
  return new Promise((resolve,reject)=>{
    function fail(message) { reject(new PackingAccessError(message)) }
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
    const client=window.google.accounts.oauth2.initTokenClient({
      client_id:packingGoogleClient, scope:packingScope, include_granted_scopes:false,
      prompt:select?'select_account':'',
      callback:reply=>{
        if(reply?.error || typeof reply?.access_token!=='string' || !reply.access_token ||
           typeof reply.token_type!=='string' || reply.token_type.toLowerCase()!=='bearer' ||
           typeof reply.scope!=='string' || !reply.scope.split(/\s+/).includes(packingScope)) {
          fail('Google Sheets access wasn’t granted.');
          return;
        }
        const duration=Math.min(3600,Number(reply.expires_in));
        resolve({token:reply.access_token,until:Date.now()+Math.max(0,duration-60)*1000});
      },
      error_callback:error=>fail(error?.type==='popup_closed'?'Google sign-in closed.':
        'Allow pop-ups for this site and try connecting again.')
    });
    client.requestAccessToken();
  });
}

function googleRecord(value,...fields) {
  if(!value || typeof value!=='object' || Array.isArray(value) ||
     Object.keys(value).some(key=>!fields.includes(key))) throw Error();
  return value;
}

function googleTab(body,id,sheetId,title) {
  googleRecord(body,'spreadsheetId','sheets');
  const grid=title!==undefined;
  if(body.spreadsheetId!==id || !Array.isArray(body.sheets) ||
     (grid && body.sheets.length!==1)) throw Error();
  const ids=new Set(), titles=new Set();
  let match;
  for(const sheet of body.sheets) {
    googleRecord(sheet,'properties',...(grid?['data']:[]));
    const p=googleRecord(sheet.properties,'sheetId','title');
    if(!Number.isSafeInteger(p.sheetId) || p.sheetId<0 || ids.has(p.sheetId) ||
       typeof p.title!=='string' || !p.title.trim() || titles.has(p.title)) throw Error();
    ids.add(p.sheetId);
    titles.add(p.title);
    if(p.sheetId===sheetId) match=sheet;
  }
  if(!match || (grid && match.properties.title!==title)) throw Error();
  return match;
}

function googleRows(sheet,minRows=3) {
  if(!Array.isArray(sheet.data) || sheet.data.length!==1) throw Error();
  const grid=googleRecord(sheet.data[0],'startRow','startColumn','rowData');
  const {startRow=0,startColumn=0,rowData}=grid;
  if(startRow!==0 || startColumn!==0 || !Array.isArray(rowData) ||
     rowData.length<minRows || rowData.length>2000) throw Error();
  return rowData.map(row=>{
    const {values=[]}=googleRecord(row,'values');
    if(!Array.isArray(values) || values.length>121) throw Error();
    return values.map((cell,col)=>{
      googleRecord(cell,'effectiveValue');
      if(!('effectiveValue' in cell)) return '';
      const v=googleRecord(cell.effectiveValue,'stringValue','numberValue','boolValue');
      if(Object.keys(v).length!==1) throw Error();
      if(typeof v.boolValue==='boolean') {
        const header=rowData[1]?.values?.[col]?.effectiveValue?.stringValue;
        if(!['✓','☑','✅'].includes(header?.trim())) throw Error();
        return v.boolValue?'TRUE':'FALSE';
      }
      if(Number.isFinite(v.numberValue)) return String(v.numberValue);
      if(typeof v.stringValue!=='string' || v.stringValue.length>30000) throw Error();
      return v.stringValue.trim();
    });
  });
}

function packingGoogle(pack,changed) {
  // Only the preference survives navigation. The short-lived token never
  // goes into a URL, storage, the list model, a log, or this site's server.
  const key='travel.packing.useGoogle';
  let grant, enabled=false, shared=true;
  function preference() {
    if(shared) {
      try { return localStorage.getItem(key)==='yes' } catch { shared=false }
    }
    return enabled;
  }
  enabled=preference();
  function remember(on) {
    enabled=on;
    if(shared) {
      try {
        if(on) localStorage.setItem(key,'yes');
        else localStorage.removeItem(key);
      } catch { shared=false }
    }
  }
  function forget() {
    grant=null;
    remember(false);
  }
  function reconcile() {
    const on=preference();
    if(on===enabled) return;
    enabled=on;
    grant=null;
    changed(); // Also abort an open popup or in-flight read in this guide.
  }
  window.addEventListener('storage',e=>{ if(!e.key || e.key===key) reconcile() });
  window.addEventListener('pageshow',reconcile);
  window.addEventListener('pagehide',()=>{grant=null});
  async function read(signal,select,reading,parseEvents=null) {
    const ref=/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)\/edit#gid=(\d+)$/.exec(pack.sheet);
    if(!ref || !Number.isSafeInteger(Number(ref[2]))) throw Error();
    const id=ref[1], sheetId=Number(ref[2]);
    // Recheck before sending or applying anything, even while a background
    // tab's storage event is queued. A routine read never restores opt-in.
    function current() {
      signal.throwIfAborted();
      reconcile();
      signal.throwIfAborted();
    }
    current();
    if(select || !grant || !(Date.now()<grant.until)) {
      grant=null;
      const next=await packingAuthorization(signal,select||!enabled);
      current();
      grant=next;
    }
    reading();
    const endpoint='https://sheets.googleapis.com/v4/spreadsheets/'+id;
    async function get(params) {
      current();
      let response;
      try {
        response=await fetch(endpoint+'?'+new URLSearchParams(params),{
          signal,method:'GET',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
          headers:{Authorization:'Bearer '+grant.token}
        });
      } catch {
        current();
        throw new PackingAccessError('Couldn’t reach Google Sheets. Try connecting again.');
      }
      current();
      if([401,403,404].includes(response.status)) {
        grant=null;
        if(response.status===401) throw new PackingAccessError('Google access expired. Please reconnect.');
        if(response.status===404) throw new PackingAccessError('Google couldn’t find or open this Sheet.');
        // Only use known reason codes. Google messages can include private details.
        let reasons=[];
        try {
          const raw=await response.text();
          if(raw.length<=1024*1024) {
            const details=JSON.parse(raw)?.error?.details;
            if(Array.isArray(details)) reasons=details.map(detail=>detail?.reason);
          }
        } catch {}
        current();
        if(reasons.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT'))
          throw new PackingAccessError('Google rejected the Sheets permission. Please reconnect.');
        if(reasons.includes('SERVICE_DISABLED'))
          throw new PackingAccessError('The Google Sheets API is disabled for this app.');
        throw new PackingAccessError('Google denied this read. Sheet permissions or an organization policy may restrict access.');
      }
      if(response.status!==200) throw new PackingAccessError('Google Sheets is unavailable. Please try again later.');
      const raw=await response.text();
      current();
      if(raw.length>(parseEvents?8:1)*1024*1024) throw Error();
      return JSON.parse(raw);
    }
    try {
      const metadata=await get({fields:'spreadsheetId,sheets(properties(sheetId,title))'});
      current();
      const title=googleTab(metadata,id,sheetId).properties.title;
      const body=await get({
        ranges:"'"+title.replace(/'/g,"''")+"'",
        fields:'spreadsheetId,sheets(properties(sheetId,title),data(startRow,startColumn,rowData(values(effectiveValue))))'
      });
      current();
      const rows=googleRows(googleTab(body,id,sheetId,title),parseEvents?2:3);
      if(parseEvents) {
        const result=parseEvents(rows);
        current();
        if(!enabled && select) remember(true);
        return result;
      }
      // A live response pins both IDs, so a renamed list is safe. CSV must
      // still match the published title because it carries no authenticated ID.
      if(!rows[0]?.[1]) throw Error();
      const result={...pack,title:rows[0][1]};
      result.groups=await sheetGroups(result,rows);
      current();
      if(!enabled && select) remember(true);
      return result;
    } catch(error) {
      current();
      if(error instanceof PackingAccessError) throw error;
      if(parseEvents) throw new PackingAccessError('Couldn’t verify this itinerary tab. Check its headings and values.');
      throw new PackingAccessError('Couldn’t verify this packing tab. Check its headings and checkboxes.');
    }
  }
  return {read,forget,reconcile,get enabled(){return enabled}};
}
