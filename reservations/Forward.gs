// Manager's private standalone Google Apps Script. Run start once.
const mailbox = __OWNER__;
const query = __QUERY__;
// The only people this script ever writes to.
const people = __PEOPLE__;
const api = 'https://gmail.googleapis.com/gmail/v1/users/me';
const inbox = '__API__/travel/api/ri/collect';

function start() {
  checkMail();
  for (const t of ScriptApp.getProjectTriggers()) {
    if (t.getHandlerFunction() === 'checkMail') ScriptApp.deleteTrigger(t);
  }
  ScriptApp.newTrigger('checkMail').timeBased().everyMinutes(5).create();
}

function send(m) {
  if (!people.includes(String(m.to).toLowerCase())) throw Error('Not a Travel manager.');
  MailApp.sendEmail(Object.assign({to:m.to,subject:m.subject,body:m.text,name:'Kibera Travel'},m.html?{htmlBody:m.html}:{}));
}

// Half an hour without one good check sends one email. The next good check resets it.
function checkMail() {
  const props = PropertiesService.getScriptProperties();
  try { check(); props.setProperty('missed','0'); }
  catch (e) {
    const missed = Number(props.getProperty('missed')||0)+1;
    props.setProperty('missed',String(missed));
    if (missed===6) send({to:mailbox,subject:'Travel: email checks have stopped',text:'Six checks in a row did not work.\n\n'+e.message+
      '\n\nNew emails wait and are picked up when it works again.'});
    throw e;
  }
}

function check() {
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
    function submit(message,more) {
      const r = UrlFetchApp.fetch(inbox,{method:'post',headers:{'X-Collector':'1'},
        contentType:'application/json',payload:JSON.stringify(Object.assign({key,message},more)),
        followRedirects:false,muteHttpExceptions:true});
      if (r.getResponseCode()!==200) throw Error('Res Inbox returned '+r.getResponseCode()+'. Check the connection in Travel.');
      return JSON.parse(r.getContentText());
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
      const sent=JSON.parse(props.getProperty('sent')||'[]');
      const answers=submit(undefined,{mails:true,sent:sent.slice(-50)}).mail||[];
      props.setProperty('through',String(now));
      // An answer is noted before it goes out, so it can be missed but never sent twice.
      for (const m of answers) if (!sent.includes(m.id)) {
        sent.push(m.id);
        props.setProperty('sent',JSON.stringify(sent.slice(-50)));
        send(m);
      }
    }
  } finally { lock.releaseLock(); }
}
