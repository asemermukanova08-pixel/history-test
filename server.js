const express=require('express'), session=require('express-session'), SQLiteStore=require('connect-sqlite3')(session);
const Database=require('better-sqlite3'), bcrypt=require('bcryptjs'), helmet=require('helmet'), rateLimit=require('express-rate-limit');
const crypto=require('crypto'), fs=require('fs'), path=require('path');
const app=express(), PORT=process.env.PORT||3000, DB_DIR=process.env.DATA_DIR||__dirname;
fs.mkdirSync(DB_DIR,{recursive:true});
if(!process.env.SESSION_SECRET||!process.env.ADMIN_PASSWORD_HASH) {
 console.error('Set SESSION_SECRET and ADMIN_PASSWORD_HASH environment variables before starting.'); process.exit(1);
}
const db=new Database(path.join(DB_DIR,'test.sqlite')); db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,surname TEXT NOT NULL,first_name TEXT NOT NULL,class_name TEXT NOT NULL,identity_key TEXT UNIQUE NOT NULL,variant INTEGER NOT NULL,status TEXT NOT NULL,idx INTEGER NOT NULL DEFAULT 0,answers TEXT NOT NULL DEFAULT '{}',deadline INTEGER,started_at INTEGER NOT NULL,finished_at INTEGER,score INTEGER,absence_count INTEGER NOT NULL DEFAULT 0,absence_seconds INTEGER NOT NULL DEFAULT 0,last_seen INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,attempt_id TEXT NOT NULL,question_no INTEGER NOT NULL,event_type TEXT NOT NULL,left_at INTEGER NOT NULL,returned_at INTEGER,duration_seconds INTEGER);
CREATE TABLE IF NOT EXISTS assignments(id INTEGER PRIMARY KEY AUTOINCREMENT,surname TEXT NOT NULL,first_name TEXT NOT NULL,class_name TEXT NOT NULL,variant INTEGER NOT NULL,identity_key TEXT UNIQUE NOT NULL);
`);
const QUESTIONS=[[["Сколько общеобразовательных школ функционировало в Казахстане к 1950 году?", ["7 500", "8 080", "9 088", "10 500"], 2, 30], ["Какая проблема казахских школ отмечена в параграфе?", ["В них сократили срок обучения", "Их количество значительно уменьшилось", "В них прекратили преподавать естественные науки", "Их перевели на вечернюю форму обучения"], 1, 30], ["В каком году школьная реформа предусмотрела поступление в первый класс с шести лет?", ["1970", "1980", "1984", "1988"], 2, 30], ["С каким языком обучения школы преобладали в Казахстане во второй половине XX века?", ["С казахским", "С немецким", "С русским", "С английским"], 2, 30], ["В каком году приняли постановление о дальнейшем развитии высшего и среднего образования в Казахской ССР?", ["1945", "1947", "1949", "1955"], 1, 30], ["Какие учебные заведения открывались в областных центрах в 1950-е годы?", ["Военные академии", "Педагогические институты", "Частные лицеи", "Высшие технические училища"], 1, 30], ["До какого года, согласно параграфу, всеобщее образование в Казахстане было восьмилетним?", ["До 1950 года", "До 1963 года", "До 1970 года", "До 1985 года"], 1, 30], ["Какой процент учителей имел высшее образование в 1954–1955 годах?", ["10%", "15%", "25%", "40%"], 1, 30], ["Сколько средств выделили на школьное образование в 1946 году?", ["65,1 млн руб.", "85,6 млн руб.", "110 млн руб.", "146,5 млн руб."], 1, 30], ["Какое постановление было принято в 1966 году?", ["О переходе ко всеобщему обязательному семилетнему обучению", "О дальнейшем улучшении работы средней общеобразовательной школы", "О переходе ко всеобщему обязательному восьмилетнему обучению", "О дальнейшем развитии высшего и среднего образования в Казахской ССР"], 1, 60]], [["На что выделили дополнительные средства по постановлению 1947 года?", ["На строительство школ и других учебных заведений и их оснащение", "На строительство жилья для выпускников школ", "На переоборудование совхозов в учебные хозяйства", "На открытие только вечерних и заочных школ"], 0, 60], ["К какому обязательному обучению начали переходить после принятия мер в 1949 году?", ["К четырёхлетнему", "К восьмилетнему", "К десятилетнему", "К семилетнему"], 3, 30], ["Сколько средств выделили на школьное образование в 1950 году?", ["85,6 млн руб.", "146,5 млн руб.", "110 млн руб.", "65,1 млн руб."], 1, 30], ["Какие учреждения создавали для обучения детей в малонаселённых районах?", ["Педагогические институты", "Вечерние школы", "Интернатные учреждения", "Технические училища"], 2, 30], ["Чему был посвящён закон об образовании, принятый в 1959 году?", ["Укреплению связи школы с жизнью и развитию народного образования", "Переходу к обучению с шести лет", "Введению всеобщего семилетнего обучения", "Открытию педагогических институтов в областных центрах"], 0, 60], ["С какого учебного года начался переход ко всеобщему обязательному восьмилетнему обучению?", ["С 1949/1950", "С 1954/1955", "С 1966/1967", "С 1962/1963"], 3, 30], ["С каким процессом параграф связывает закрытие и преобразование многих казахских школ?", ["С открытием педагогических институтов", "С прибытием переселенцев в ходе освоения целины", "С переходом к обучению с шести лет", "С созданием государственного комитета по управлению вузами"], 1, 60], ["Когда начался переход к общему среднему образованию?", ["В 1950-е годы", "В 1960-е годы", "В 1970-е годы", "В 1980-е годы"], 2, 30], ["Чему уделили особое внимание в школьной реформе 1984 года?", ["Расширению сети интернатов", "Набору местной молодёжи в центральные вузы", "Открытию заочных школ", "Качеству материально-технической базы школ"], 3, 30], ["Зачем в 1959 году создали государственный комитет, ведавший вузами республики?", ["Для централизации управления вузами", "Для перехода ко всеобщему восьмилетнему обучению", "Для управления школами-интернатами", "Для организации приёма шестилетних детей в школу"], 0, 60]], [["Почему в послевоенные годы Казахстану требовались специалисты с широкой подготовкой?", ["Сокращалось число совхозов", "Начался переход к обучению с шести лет", "Росли промышленные предприятия и создавались новые совхозы", "Вузы переводили студентов на заочное обучение"], 2, 60], ["Какую меру предусмотрело постановление 1947 года для подготовки кадров из местной молодёжи?", ["Сократило сроки обучения в вузах", "Перевело студентов на вечернюю форму обучения", "Направило выпускников школ на работу в интернаты", "Расширило набор местной молодёжи в центральные вузы страны"], 3, 60], ["Сколько учащихся насчитывалось в общеобразовательных школах Казахстана к 1950 году?", ["439 тыс.", "1 млн 439 тыс.", "1 млн 900 тыс.", "2 млн 439 тыс."], 1, 30], ["Сколько детей училось в интернатных учреждениях к 1953 году?", ["Около 40 тыс.", "Около 15 тыс.", "Около 60 тыс.", "Около 85 тыс."], 0, 30], ["Какие школы создавали по мере необходимости в дополнение к обычным дневным школам?", ["Только школы-интернаты", "Специализированные спортивные школы", "Вечерние и заочные школы", "Педагогические школы при вузах"], 2, 30], ["Какое событие относится к 1959 году?", ["Принятие постановления об улучшении работы средней школы", "Принятие закона об укреплении связи школы с жизнью", "Начало обучения детей с шести лет", "Принятие мер по переходу к обязательному семилетнему обучению"], 1, 60], ["Что произошло со многими казахскими школами в период освоения целины?", ["Их преобразовали в педагогические институты", "Их перевели на заочную форму обучения", "Их объединили в сеть областных интернатов", "Их закрыли или преобразовали в русские либо смешанные школы"], 3, 60], ["Когда объявили о полном осуществлении обязательного общего среднего образования?", ["В начале 1980-х годов", "В начале 1950-х годов", "В начале 1960-х годов", "В начале 1970-х годов"], 0, 30], ["Какое событие произошло раньше остальных?", ["Начался переход ко всеобщему восьмилетнему обучению", "Приняли постановление об улучшении работы средней школы", "Приняли меры по переходу ко всеобщему семилетнему обучению", "Начали принимать детей в первый класс с шести лет"], 2, 60], ["Во что позднее преобразовали государственный комитет, ведавший вузами республики?", ["В Академию наук Казахской ССР", "В Министерство высшего и среднего специального образования Казахстана", "В сеть областных педагогических институтов", "В комитет по управлению школами-интернатами"], 1, 60]], [["Какая школа в параграфе называется малокомплектной?", ["Школа, в которой учатся только дети младших классов", "Школа с исключительно заочной формой обучения", "Школа при педагогическом институте", "Школа в малонаселённой местности с небольшим числом детей и объединёнными или неполными классами"], 3, 60], ["Почему после Великой Отечественной войны особое внимание уделяли пополнению кадров?", ["Число специалистов сократилось из-за войны", "Сократилось число промышленных предприятий", "Прекратился набор в центральные вузы", "В школах отменили среднее образование"], 0, 30], ["Как изменилось финансирование школьного образования с 1946 по 1950 год?", ["Снизилось со 146,5 млн до 85,6 млн рублей", "Сохранилось на уровне 85,6 млн рублей", "Выросло с 85,6 млн до 146,5 млн рублей", "Выросло с 65,1 млн до 85,6 млн рублей"], 2, 60], ["К какому сроку обучения стремились перейти в областных и крупных промышленных центрах на рубеже 1950-х годов?", ["К семилетнему", "К десятилетнему", "К восьмилетнему", "К двенадцатилетнему"], 1, 30], ["Какое событие относится к 1962/1963 учебному году?", ["Начало перехода ко всеобщему обязательному восьмилетнему обучению", "Принятие мер по переходу ко всеобщему обязательному семилетнему обучению", "Начало приёма шестилетних детей в первый класс", "Объявление о полном осуществлении обязательного общего среднего образования"], 0, 60], ["В каком году приняли постановление о дальнейшем улучшении работы средней общеобразовательной школы?", ["1947", "1949", "1959", "1966"], 3, 30], ["Что сделали в 1959 году для централизации управления вузами республики?", ["Открыли первые вечерние школы", "Расширили сеть школ-интернатов", "Создали государственный комитет", "Ввели обязательное восьмилетнее обучение"], 2, 30], ["Какой факт из параграфа показывает, что в середине 1950-х годов учителей с высшим образованием было мало?", ["В интернатах училось около 40 тыс. детей", "В 1954–1955 годах высшее образование имели только 15% учителей", "К 1950 году работало 9 088 общеобразовательных школ", "В 1950 году на школы выделили 146,5 млн рублей"], 1, 60], ["В каком возрасте дети стали поступать в первый класс по реформе 1984 года?", ["С пяти лет", "С семи лет", "С восьми лет", "С шести лет"], 3, 30], ["В какой последовательности расширялось обязательное образование?", ["Семилетнее → восьмилетнее → общее среднее", "Восьмилетнее → семилетнее → общее среднее", "Общее среднее → семилетнее → восьмилетнее", "Семилетнее → общее среднее → восьмилетнее"], 0, 30]]];
const letters=['A','B','C','D'];
const norm=s=>String(s||'').trim().toLocaleLowerCase('ru-RU').replace(/\s+/g,' ');
const identity=(s,n,c)=>[s,n,c].map(norm).join('|');
const now=()=>Date.now();
const getAttempt=id=>db.prepare('SELECT * FROM attempts WHERE id=?').get(id);
const ownAttempt=(req,id)=>{const a=getAttempt(id); return a&&req.session.studentAttempt===id?a:null};
const publicQuestion=(a)=>{const q=QUESTIONS[a.variant-1][a.idx];return {number:a.idx+1,total:10,text:q[0],options:q[1],seconds:q[3],deadline:a.deadline};};
function scoreAttempt(a, finalStatus='completed'){
 const ans=JSON.parse(a.answers), qs=QUESTIONS[a.variant-1]; let score=0;
 qs.forEach((q,i)=>{if(ans[i]===q[2])score++;});
 db.prepare("UPDATE attempts SET status=?,finished_at=?,score=?,deadline=NULL WHERE id=? AND status='in_progress'").run(finalStatus,now(),score,a.id);
}
function advanceExpired(a){
 while(a.status==='in_progress' && a.deadline && now()>=a.deadline){
  const next=a.idx+1;
  if(next>=10){scoreAttempt(a,'expired');a=getAttempt(a.id);break;}
  db.prepare('UPDATE attempts SET idx=?,deadline=? WHERE id=?').run(next,now()+QUESTIONS[a.variant-1][next][3]*1000,a.id);
  a=getAttempt(a.id);
 }
 return a;
}
app.use(helmet({contentSecurityPolicy:false}));
app.use(express.json({limit:'100kb'}));
app.use(session({store:new SQLiteStore({db:'sessions.sqlite',dir:DB_DIR}),secret:process.env.SESSION_SECRET,resave:false,saveUninitialized:false,cookie:{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',maxAge:1000*60*60*24*30}}));
app.use('/api/',rateLimit({windowMs:60000,limit:120,standardHeaders:true,legacyHeaders:false}));
const teacher=(req,res,next)=>req.session.teacher?next():res.status(401).json({error:'Требуется авторизация учителя'});
app.get('/api/config',(req,res)=>res.json({subject:'История Казахстана',grade:'9 класс',topic:'Развитие образования и науки в Казахстане во второй половине XX века'}));
app.post('/api/student/start',(req,res)=>{
 let {surname,firstName,className,variant}=req.body;
 if(![surname,firstName,className].every(x=>typeof x==='string'&&x.trim())||![1,2,3,4].includes(Number(variant)))return res.status(400).json({error:'Заполните фамилию, имя, класс и выберите вариант.'});
 surname=surname.trim();firstName=firstName.trim();className=className.trim();
 const key=identity(surname,firstName,className), assigned=db.prepare('SELECT variant FROM assignments WHERE identity_key=?').get(key);
 if(assigned)variant=assigned.variant;
 let a=db.prepare('SELECT * FROM attempts WHERE identity_key=?').get(key);
 if(!a){
  const id=crypto.randomUUID(), t=now();
  try{db.prepare("INSERT INTO attempts(id,surname,first_name,class_name,identity_key,variant,status,idx,answers,deadline,started_at,last_seen) VALUES(?,?,?,?,?,?,'ready',0,'{}',NULL,?,?)").run(id,surname,firstName,className,key,Number(variant),t,t);}
  catch(e){return res.status(409).json({error:'Попытка уже существует. Обратитесь к учителю.'});}
  a=getAttempt(id);
 } else if(a.status==='in_progress') a=advanceExpired(a);
 req.session.studentAttempt=a.id;
 if(a.status==='completed'||a.status==='expired')return res.json({status:'completed',attemptId:a.id,score:a.score});
 if(a.status==='ready')return res.json({status:'ready',attemptId:a.id,variant:a.variant,assigned:!!assigned});
 res.json({status:'in_progress',attemptId:a.id,question:publicQuestion(a),variant:a.variant,assigned:!!assigned});
});
app.post('/api/student/begin',(req,res)=>{
 const a=ownAttempt(req,req.session.studentAttempt);if(!a)return res.status(404).json({error:'Попытка не найдена.'});
 if(a.status==='ready'){const t=now();db.prepare("UPDATE attempts SET status='in_progress',deadline=?,started_at=?,last_seen=? WHERE id=? AND status='ready'").run(t+QUESTIONS[a.variant-1][0][3]*1000,t,t,a.id);}
 const fresh=getAttempt(a.id);if(fresh.status==='completed'||fresh.status==='expired')return res.json({status:'completed',score:fresh.score});
 if(fresh.status==='in_progress')return res.json({status:'in_progress',question:publicQuestion(advanceExpired(fresh))});
 return res.status(409).json({error:'Не удалось запустить тест.'});
});
app.get('/api/student/state',(req,res)=>{
 const a=ownAttempt(req,req.session.studentAttempt);if(!a)return res.status(404).json({error:'Попытка не найдена.'});
 let fresh=advanceExpired(a);
 if(fresh.status==='completed')return res.json({status:'completed',score:fresh.score,attemptId:fresh.id});
 res.json({status:fresh.status,question:publicQuestion(fresh),variant:fresh.variant});
});
app.post('/api/student/answer',(req,res)=>{
 const a=ownAttempt(req,req.session.studentAttempt);if(!a)return res.status(404).json({error:'Попытка не найдена.'});
 let fresh=advanceExpired(a);if(fresh.status==='completed'||fresh.status==='expired')return res.json({status:'completed',score:fresh.score});
 const {answer,questionNumber}=req.body;
 if(Number.isInteger(questionNumber)&&questionNumber<fresh.idx+1)return res.json({status:'in_progress',question:publicQuestion(fresh),duplicate:true});
 if(Number.isInteger(questionNumber)&&questionNumber!==fresh.idx+1)return res.status(409).json({error:'Номер вопроса не совпадает с текущей попыткой.'});
 if(answer!==null&&(!Number.isInteger(answer)||answer<0||answer>3))return res.status(400).json({error:'Некорректный ответ.'});
 if(now()>=fresh.deadline){fresh=advanceExpired(fresh);return res.json(fresh.status==='completed'?{status:'completed',score:fresh.score}:{status:'in_progress',question:publicQuestion(fresh),expired:true});}
 const answers=JSON.parse(fresh.answers);if(answer!==null)answers[fresh.idx]=answer;
 db.prepare('UPDATE attempts SET answers=?,last_seen=? WHERE id=?').run(JSON.stringify(answers),now(),fresh.id);
 if(fresh.idx===9){scoreAttempt(getAttempt(fresh.id));const done=getAttempt(fresh.id);return res.json({status:'completed',score:done.score});}
 const next=fresh.idx+1, deadline=now()+QUESTIONS[fresh.variant-1][next][3]*1000;
 db.prepare('UPDATE attempts SET idx=?,deadline=?,last_seen=? WHERE id=?').run(next,deadline,now(),fresh.id);
 fresh=getAttempt(fresh.id);res.json({status:'in_progress',question:publicQuestion(fresh)});
});
app.post('/api/student/finish',(req,res)=>{
 const a=ownAttempt(req,req.session.studentAttempt);if(!a)return res.status(404).json({error:'Попытка не найдена.'});
 let fresh=advanceExpired(a);if(fresh.status==='completed'||fresh.status==='expired')return res.json({status:'completed',score:fresh.score});
 const {answer,questionNumber}=req.body;
 if(Number.isInteger(questionNumber)&&questionNumber<fresh.idx+1)return res.json({status:'completed',score:fresh.score??0,duplicate:true});
 const answers=JSON.parse(fresh.answers);
 if(Number.isInteger(answer)&&answer>=0&&answer<=3&&now()<fresh.deadline)answers[fresh.idx]=answer;
 db.prepare('UPDATE attempts SET answers=?,last_seen=? WHERE id=?').run(JSON.stringify(answers),now(),fresh.id);
 scoreAttempt(getAttempt(fresh.id));fresh=getAttempt(fresh.id);
 res.json({status:'completed',score:fresh.score});
});
app.get('/api/student/result',(req,res)=>{
 const a=ownAttempt(req,req.session.studentAttempt);if(!a)return res.status(404).json({error:'Результат доступен только в сессии вашей попытки.'});
 if(!['completed','expired'].includes(a.status))return res.status(409).json({error:'Тест ещё не завершён.'});
 res.json({score:a.score,total:10,status:a.status});
});
app.post('/api/student/event',(req,res)=>{
 const a=ownAttempt(req,req.session.studentAttempt);if(!a||a.status!=='in_progress')return res.status(403).end();
 const {type,phase,token}=req.body;const t=now();
 if(phase==='leave'){
  const active=db.prepare("SELECT id FROM events WHERE attempt_id=? AND returned_at IS NULL").get(a.id);
  if(!active)db.prepare('INSERT INTO events(attempt_id,question_no,event_type,left_at) VALUES(?,?,?,?)').run(a.id,a.idx+1,String(type||'visibility').slice(0,40),t);
 } else if(phase==='return'){
  const e=db.prepare('SELECT * FROM events WHERE attempt_id=? AND returned_at IS NULL ORDER BY id DESC LIMIT 1').get(a.id);
  if(e){const duration=Math.max(0,Math.floor((t-e.left_at)/1000));db.prepare('UPDATE events SET returned_at=?,duration_seconds=? WHERE id=?').run(t,duration,e.id);db.prepare('UPDATE attempts SET absence_count=absence_count+1,absence_seconds=absence_seconds+?,last_seen=? WHERE id=?').run(duration,t,a.id);}
 }
 db.prepare('UPDATE attempts SET last_seen=? WHERE id=?').run(t,a.id);res.json({ok:true});
});
app.post('/api/teacher/login',async(req,res)=>{
 const pass=String(req.body.password||'');
 if(!await bcrypt.compare(pass,process.env.ADMIN_PASSWORD_HASH))return res.status(401).json({error:'Неверный пароль.'});
 req.session.teacher=true;res.json({ok:true});
});
app.post('/api/teacher/logout',teacher,(req,res)=>{req.session.teacher=false;res.json({ok:true});});
app.get('/api/teacher/attempts',teacher,(req,res)=>{
 const rows=db.prepare('SELECT * FROM attempts ORDER BY started_at DESC').all();
 const events=db.prepare('SELECT * FROM events ORDER BY left_at').all();
 res.json({attempts:rows.map(a=>({id:a.id,surname:a.surname,firstName:a.first_name,className:a.class_name,variant:a.variant,score:a.score,status:(a.status==='in_progress'||a.status==='ready')?'В процессе':a.status==='completed'?'Завершён':'Время истекло',date:a.finished_at||a.started_at,absenceCount:a.absence_count,absenceSeconds:a.absence_seconds,lastSeen:a.last_seen,openEvent:events.find(e=>e.attempt_id===a.id&&!e.returned_at)||null})),assignments:db.prepare('SELECT surname,first_name AS firstName,class_name AS className,variant FROM assignments').all()});
});
app.get('/api/teacher/attempt/:id',teacher,(req,res)=>{
 const a=getAttempt(req.params.id);if(!a)return res.status(404).json({error:'Не найдено'});
 const answers=JSON.parse(a.answers),qs=QUESTIONS[a.variant-1];
 res.json({student:{surname:a.surname,firstName:a.first_name,className:a.class_name,variant:a.variant,status:a.status,score:a.score},questions:qs.map((q,i)=>({number:i+1,text:q[0],options:q[1],correct:q[2],selected:answers[i]??null,points:answers[i]===q[2]?1:0,seconds:q[3]})),events:db.prepare('SELECT * FROM events WHERE attempt_id=? ORDER BY left_at').all(a.id)});
});
app.post('/api/teacher/assignment',teacher,(req,res)=>{
 const {surname,firstName,className,variant}=req.body;
 if(![surname,firstName,className].every(x=>String(x||'').trim())||![1,2,3,4].includes(Number(variant)))return res.status(400).json({error:'Заполните все поля.'});
 const key=identity(surname,firstName,className);
 db.prepare('INSERT INTO assignments(surname,first_name,class_name,variant,identity_key) VALUES(?,?,?,?,?) ON CONFLICT(identity_key) DO UPDATE SET variant=excluded.variant,surname=excluded.surname,first_name=excluded.first_name,class_name=excluded.class_name').run(surname.trim(),firstName.trim(),className.trim(),Number(variant),key);
 res.json({ok:true});
});
app.get('/api/teacher/export.csv',teacher,(req,res)=>{
 const rows=db.prepare('SELECT surname,first_name,class_name,variant,score,status,started_at,absence_count,absence_seconds FROM attempts ORDER BY started_at DESC').all();
 const csv=['Фамилия;Имя;Класс;Вариант;Правильных ответов;Баллы;Статус;Дата и время;Количество уходов;Общее время отсутствия',...rows.map(a=>[a.surname,a.first_name,a.class_name,a.variant,a.score??'',a.score??'',(a.status==='completed'?'Завершён':a.status==='expired'?'Время истекло':'В процессе'),a.started_at,a.absence_count,a.absence_seconds].map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';'))].join('\n');
 res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="results.csv"');res.send('\uFEFF'+csv);
});
app.use(express.static(path.join(__dirname,'public')));
app.listen(PORT,()=>console.log('Listening on '+PORT));
