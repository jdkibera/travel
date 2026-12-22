// Manager's private standalone Google Apps Script. Run start once.
const mailbox = __OWNER__;
const query = __QUERY__;
const api = 'https://gmail.googleapis.com/gmail/v1/users/me';
const inbox = '__API__/travel/api/ri/collect';

function start() {
  checkMail();
  for (const t of ScriptApp.getProjectTriggers()) {
    if (t.getHandlerFunction() === 'checkMail') ScriptApp.deleteTrigger(t);
  }
  ScriptApp.newTrigger('checkMail').timeBased().everyMinutes(5).create();
}

function checkMail() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(2000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const key = props.getProperty('RI_KEY');
    if (!key) throw Error('Set RI_KEY in Project settings first.');
    function gmail(path) {
      const r = UrlFetchApp.fetch(api+path,{headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},
        followRedirects:false,muteHttpExceptions:true});
      if (r.getResponseCode()!==200) throw Error('Gmail check failed. Check read permission.');
      return JSON.parse(r.getContentText());
    }
    function submit(message) {
      const r = UrlFetchApp.fetch(inbox,{method:'post',headers:{'X-Collector':'1'},
        contentType:'application/json',payload:JSON.stringify({key,message}),
        followRedirects:false,muteHttpExceptions:true});
      if (r.getResponseCode()!==200) throw Error('Res Inbox returned '+r.getResponseCode()+'. Check the connection in Travel.');
    }
    if (gmail('/profile').emailAddress.toLowerCase()!==mailbox) throw Error('Choose the Travel mailbox account.');
    const now = Math.floor(Date.now()/1000);
    const since = Math.max(1797925560,Number(props.getProperty('through')||0)-86400);
    let page='', ids=[];
    const done=JSON.parse(props.getProperty('recent')||'[]');
    do {
      const list = gmail('/messages?maxResults=100&q='+encodeURIComponent(query+' after:'+(since-1))+
        (page?'&pageToken='+encodeURIComponent(page):''));
      for (const row of list.messages||[]) if (!done.includes(row.id)) ids.push(row.id);
      page=list.nextPageToken;
    } while (page);
    let failed=0;
    for (const id of ids.reverse().slice(0,10)) {
      try {
        const msg=gmail('/messages/'+id+'?format=raw');
        if (!(msg.labelIds||[]).some(x=>['TRASH','SPAM','DRAFT'].includes(x))) submit(msg);
        done.push(id);
        props.setProperty('recent',JSON.stringify(done.slice(-350)));
      } catch(e) { failed++; }
    }
    if (failed) throw Error('Some forwards need attention. Unprocessed messages will be retried.');
    if (ids.length<=10) {
      submit();
      props.setProperty('through',String(now));
    }
  } finally { lock.releaseLock(); }
}
