const chat=document.getElementById('chat');
const input=document.getElementById('msg');

function send(){
  const t=input.value.trim();
  if(!t)return;
  add('YOU: '+t,'user');
  input.value='';
  const reply=add('J.A.R.V.I.S: Processing...','ai');
  setTimeout(()=>{
    reply.innerText='J.A.R.V.I.S: Systems online. How may I assist you, Boss?';
    chat.scrollTop=chat.scrollHeight;
  },1000);
}

function add(text,who){
  const d=document.createElement('div');
  d.className='msg '+who;
  d.innerText=text;
  chat.appendChild(d);
  chat.scrollTop=chat.scrollHeight;
  return d;
}

document.getElementById('send').onclick=send;
input.addEventListener('keydown',e=>{
  if(e.key==='Enter')send();
});
