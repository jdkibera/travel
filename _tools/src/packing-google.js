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
        if(reply?.error || !reply?.access_token || reply.token_type?.toLowerCase()!=='bearer' ||
           !reply.scope?.split(/\s+/).includes(packingScope)) {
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

function googleRows(body,id,sheetId) {
  const match=body.valueRanges?.[0], range=match?.valueRange;
  if(body.spreadsheetId!==id || body.valueRanges?.length!==1 || match?.dataFilters?.length!==1 ||
     match.dataFilters[0]?.gridRange?.sheetId!==sheetId || range?.majorDimension!=='ROWS' ||
     !Array.isArray(range.values) || range.values.length>2000) throw Error();
  return range.values.map(row=>{
    if(!Array.isArray(row) || row.length>121) throw Error();
    return row.map((value,col)=>{
      if(value==null) return '';
      if(typeof value==='boolean') {
        if(!['✓','☑','✅'].includes(range.values[1]?.[col]?.trim())) throw Error();
        return value?'TRUE':'FALSE';
      }
      if((typeof value!=='string' && !Number.isFinite(value)) || String(value).length>30000) throw Error();
      return String(value).trim();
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
  async function read(signal,select,reading) {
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
    const response=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+id+'/values:batchGetByDataFilter',{
      signal,method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{Authorization:'Bearer '+grant.token,'Content-Type':'application/json'},
      body:JSON.stringify({dataFilters:[{gridRange:{sheetId}}],majorDimension:'ROWS',valueRenderOption:'UNFORMATTED_VALUE'})
    });
    signal.throwIfAborted();
    if([401,403,404].includes(response.status)) {
      grant=null;
      throw new PackingAccessError(response.status===401?'Google access expired. Please reconnect.':
        'Can’t open this Sheet. Choose a Google account with access to the workbook.');
    }
    if(!response.ok) throw new PackingAccessError('Google Sheets is unavailable. Please try again later.');
    try {
      const raw=await response.text();
      if(raw.length>1024*1024) throw Error();
      const rows=googleRows(JSON.parse(raw),id,sheetId);
      // A live response pins both IDs, so a renamed list is safe. CSV must
      // still match the published title because it carries no authenticated ID.
      if(!rows[0]?.[1]) throw Error();
      const result={...pack,title:rows[0][1]};
      result.groups=await sheetGroups(result,rows);
      current();
      if(!enabled && select) remember(true);
      return result;
    } catch {
      throw new PackingAccessError('Couldn’t verify this packing tab. Check its headings and checkboxes.');
    }
  }
  return {read,forget,reconcile,get enabled(){return enabled}};
}
