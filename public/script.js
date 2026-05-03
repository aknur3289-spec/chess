/* ===========================
   CHESS ENGINE (full rules)
   =========================== */
const PIECES = {
  wK:'♔',wQ:'♕',wR:'♖',wB:'♗',wN:'♘',wP:'♙',
  bK:'♚',bQ:'♛',bR:'♜',bB:'♝',bN:'♞',bP:'♟'
};

let board = [], selected = null, turn = 'w', moveHistory = [],
    gameOver = false, flipped = false, gameMode = 'ai',
    lastMove = null, enPassant = null, castling = {wK:true,wQ:true,bK:true,bQ:true},
    capturedW = [], capturedB = [], whiteTime = 600, blackTime = 600,
    clockInterval = null;

// Pending promotion
let pendingPromotion = null;

function initBoard() {
  board = Array(8).fill(null).map(()=>Array(8).fill(null));
  const order = ['R','N','B','Q','K','B','N','R'];
  for(let c=0;c<8;c++){
    board[0][c]='b'+order[c];
    board[1][c]='bP';
    board[6][c]='wP';
    board[7][c]='w'+order[c];
  }
}

function newGame() {
  initBoard();
  selected = null; turn = 'w'; moveHistory = []; gameOver = false;
  lastMove = null; enPassant = null; capturedW = []; capturedB = [];
  castling = {wK:true,wQ:true,bK:true,bQ:true};
  whiteTime = 600; blackTime = 600;
  clearInterval(clockInterval); startClock();
  renderBoard(); renderMoves(); updateStatus('Ваш ход. Играйте белыми.');
  updateCoach('Партия началась! Классическое начало: 1.e4 или 1.d4 — контроль центра.');
  updateStats();
}

function rc(r,c) { return flipped ? [7-r,7-c] : [r,c]; }

function renderBoard(boardEl, boardData, selArg, lastMoveArg, legalMovesFor) {
  // Support rendering to a custom element (for exercises)
  const b = boardEl || document.getElementById('board');
  const bd = boardData || board;
  const sel = selArg !== undefined ? selArg : selected;
  const lm = lastMoveArg !== undefined ? lastMoveArg : lastMove;

  b.innerHTML = '';
  if (!boardEl) {
    document.getElementById('white-captured').textContent = capturedB.map(p=>PIECES[p]).join('');
    document.getElementById('black-captured').textContent = capturedW.map(p=>PIECES[p]).join('');
  }

  const squareSize = boardEl ? '56px' : '72px';
  const fontSize = boardEl ? '36px' : '46px';

  for(let r=0;r<8;r++){
    for(let c=0;c<8;c++){
      const [br,bc] = boardEl ? [r,c] : rc(r,c);
      const sq = document.createElement('div');
      sq.className = 'sq ' + ((r+c)%2===0?'light':'dark');
      sq.dataset.r = br; sq.dataset.c = bc;
      sq.style.width = squareSize;
      sq.style.height = squareSize;
      sq.style.fontSize = fontSize;

      if(sel && sel[0]===br && sel[1]===bc) sq.classList.add('selected');
      if(lm && ((lm[0]===br&&lm[1]===bc)||(lm[2]===br&&lm[3]===bc)))
        sq.classList.add('last-move');

      const p = bd[br][bc];
      if(p) {
        const span=document.createElement('span');
        span.className='piece ' + (p[0]==='b' ? 'piece-black' : 'piece-white');
        span.textContent=PIECES[p];
        sq.appendChild(span);
      }

      if (!boardEl) {
        sq.addEventListener('click', ()=>handleClick(br,bc));
        if(sel){
          const moves = getLegalMoves(sel[0],sel[1]);
          if(moves.some(m=>m[0]===br&&m[1]===bc)){
            sq.classList.add(p?'legal-capture':'legal');
          }
        }
      }
      b.appendChild(sq);
    }
  }
}

function handleClick(r,c) {
  if(gameOver) return;
  if(turn==='b' && gameMode==='ai') return;
  const p = board[r][c];
  if(selected) {
    const moves = getLegalMoves(selected[0],selected[1]);
    const mv = moves.find(m=>m[0]===r&&m[1]===c);
    if(mv) {
      // Check for pawn promotion
      const piece = board[selected[0]][selected[1]];
      if((piece==='wP'&&r===0)||(piece==='bP'&&r===7)) {
        pendingPromotion = [selected[0],selected[1],r,c];
        selected = null;
        showPromotionDialog(piece[0]);
        renderBoard();
        return;
      }
      makeMove(selected[0],selected[1],r,c);
      selected=null;
    } else if(p && p[0]===turn) { selected=[r,c]; }
    else { selected=null; }
  } else {
    if(p && p[0]===turn) selected=[r,c];
  }
  renderBoard();
}

function showPromotionDialog(color) {
  const pieces = color==='w' ? ['wQ','wR','wB','wN'] : ['bQ','bR','bB','bN'];
  const container = document.getElementById('promo-pieces');
  container.innerHTML = '';
  pieces.forEach(p => {
    const btn = document.createElement('button');
    btn.className = 'promo-piece-btn ' + (p[0]==='b'?'piece-black':'piece-white');
    btn.textContent = PIECES[p];
    btn.onclick = () => {
      document.getElementById('promo-dialog').classList.remove('open');
      if(pendingPromotion) {
        makeMove(...pendingPromotion, p);
        pendingPromotion = null;
        renderBoard();
      }
    };
    container.appendChild(btn);
  });
  document.getElementById('promo-dialog').classList.add('open');
}

function makeMove(fr,fc,tr,tc,promotion) {
  const piece = board[fr][fc];
  const target = board[tr][tc];
  if(target) {
    if(turn==='w') capturedW.push(target); else capturedB.push(target);
    document.getElementById('stat-captured').textContent = capturedW.length+capturedB.length;
  }
  // En passant capture
  if(piece==='wP'&&enPassant&&tr===enPassant[0]&&tc===enPassant[1]) {
    capturedW.push(board[tr+1][tc]); board[tr+1][tc]=null;
  }
  if(piece==='bP'&&enPassant&&tr===enPassant[0]&&tc===enPassant[1]) {
    capturedB.push(board[tr-1][tc]); board[tr-1][tc]=null;
  }
  // Castling move
  if(piece==='wK'&&fr===7&&fc===4){
    if(tr===7&&tc===6){board[7][5]='wR';board[7][7]=null;}
    if(tr===7&&tc===2){board[7][3]='wR';board[7][0]=null;}
    castling.wK=castling.wQ=false;
  }
  if(piece==='bK'&&fr===0&&fc===4){
    if(tr===0&&tc===6){board[0][5]='bR';board[0][7]=null;}
    if(tr===0&&tc===2){board[0][3]='bR';board[0][0]=null;}
    castling.bK=castling.bQ=false;
  }
  if(piece==='wR'){if(fc===0)castling.wQ=false;if(fc===7)castling.wK=false;}
  if(piece==='bR'){if(fc===0)castling.bQ=false;if(fc===7)castling.bK=false;}

  enPassant=null;
  if(piece==='wP'&&fr===6&&tr===4) enPassant=[5,fc];
  if(piece==='bP'&&fr===1&&tr===3) enPassant=[2,fc];

  board[tr][tc]=piece;
  board[fr][fc]=null;

  // Promotion
  if(piece==='wP'&&tr===0) board[tr][tc]=promotion||'wQ';
  if(piece==='bP'&&tr===7) board[tr][tc]=promotion||'bQ';

  lastMove=[fr,fc,tr,tc];
  const notation = buildAlgebraic(piece,fr,fc,tr,tc,target,board[tr][tc]);
  moveHistory.push({from:[fr,fc],to:[tr,tc],piece,notation});

  updatePhase();
  provideCoachAdvice(piece,fr,fc,tr,tc,target);

  turn = turn==='w'?'b':'w';

  // Check for check/mate
  let suffix = '';
  if(isInCheck(turn)){
    if(getAllLegalMoves(turn).length===0){
      gameOver=true;
      suffix = '#';
      const winner = turn==='w'?'Чёрные':'Белые';
      updateStatus(`♚ Шах и мат! ${winner} победили!`);
      clearInterval(clockInterval);
    } else {
      suffix = '+';
      updateStatus(`⚡ Шах! Ход ${turn==='w'?'белых':'чёрных'}.`);
    }
  } else if(getAllLegalMoves(turn).length===0){
    gameOver=true; updateStatus('½ Пат! Ничья.'); clearInterval(clockInterval);
  } else {
    updateStatus(turn==='w'?'Ваш ход. Белые.':'Ход чёрных...');
  }
  // Дописываем суффикс к последнему ходу и перерисовываем историю
  if(suffix && moveHistory.length){
    moveHistory[moveHistory.length-1].notation += suffix;
  }
  renderMoves();

  if(!gameOver && turn==='b' && gameMode==='ai') {
    setTimeout(aiMove, 600 + Math.random()*400);
  }
}

/* === ALGEBRAIC NOTATION === */
function buildAlgebraic(piece, fr, fc, tr, tc, captured, finalPiece) {
  const files = 'abcdefgh';
  const ranks = '87654321';
  const type = piece[1];
  let notation = '';

  // Castling
  if(type==='K') {
    if(fc===4 && tc===6) return 'O-O';
    if(fc===4 && tc===2) return 'O-O-O';
  }

  // Piece letter
  if(type !== 'P') notation += type;

  // Disambiguation & pawn captures
  if(type==='P') {
    if(captured || (enPassant && tr===enPassant[0] && tc===enPassant[1])) {
      notation += files[fc] + 'x';
    }
  } else if(captured) {
    notation += 'x';
  }

  // Destination
  notation += files[tc] + ranks[tr];

  // Promotion
  if(type==='P' && (tr===0||tr===7)) {
    const promo = finalPiece ? finalPiece[1] : 'Q';
    notation += '=' + promo;
  }

  return notation;
}

/* ===== MOVE GENERATION ===== */
function getLegalMoves(r,c){
  const piece=board[r][c]; if(!piece)return[];
  const pseudo=getPseudoMoves(r,c,piece);
  return pseudo.filter(([tr,tc])=>{
    const save=board[tr][tc]; const ep=enPassant;
    board[tr][tc]=piece; board[r][c]=null;
    let cap=null;
    if(piece==='wP'&&ep&&tr===ep[0]&&tc===ep[1]){cap=board[tr+1][tc];board[tr+1][tc]=null;}
    if(piece==='bP'&&ep&&tr===ep[0]&&tc===ep[1]){cap=board[tr-1][tc];board[tr-1][tc]=null;}
    const check=isInCheck(piece[0]);
    board[r][c]=piece; board[tr][tc]=save;
    if(piece==='wP'&&ep&&tr===ep[0]&&tc===ep[1]&&cap)board[tr+1][tc]=cap;
    if(piece==='bP'&&ep&&tr===ep[0]&&tc===ep[1]&&cap)board[tr-1][tc]=cap;
    return !check;
  });
}

function getPseudoMoves(r,c,piece){
  const col=piece[0],type=piece[1],moves=[];
  const add=(tr,tc)=>{if(tr>=0&&tr<8&&tc>=0&&tc<8)moves.push([tr,tc]);};
  const slide=(dr,dc)=>{let nr=r+dr,nc=c+dc;while(nr>=0&&nr<8&&nc>=0&&nc<8){if(board[nr][nc]){if(board[nr][nc][0]!==col)moves.push([nr,nc]);break;}moves.push([nr,nc]);nr+=dr;nc+=dc;};};
  const opp=col==='w'?'b':'w';
  if(type==='P'){
    const dir=col==='w'?-1:1,start=col==='w'?6:1;
    if(r+dir>=0&&r+dir<8&&!board[r+dir][c])moves.push([r+dir,c]);
    if(r===start&&!board[r+dir][c]&&!board[r+2*dir][c])moves.push([r+2*dir,c]);
    for(const dc of[-1,1]){
      if(c+dc>=0&&c+dc<8){
        if(board[r+dir]&&board[r+dir][c+dc]&&board[r+dir][c+dc][0]===opp)moves.push([r+dir,c+dc]);
        if(enPassant&&r+dir===enPassant[0]&&c+dc===enPassant[1])moves.push([r+dir,c+dc]);
      }
    }
  }
  if(type==='N'){for(const[dr,dc]of[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){const nr=r+dr,nc=c+dc;if(nr>=0&&nr<8&&nc>=0&&nc<8&&(!board[nr][nc]||board[nr][nc][0]!==col))add(nr,nc);}}
  if(type==='B'||type==='Q'){for(const[dr,dc]of[[-1,-1],[-1,1],[1,-1],[1,1]])slide(dr,dc);}
  if(type==='R'||type==='Q'){for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]])slide(dr,dc);}
  if(type==='K'){
    for(const[dr,dc]of[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]){const nr=r+dr,nc=c+dc;if(nr>=0&&nr<8&&nc>=0&&nc<8&&(!board[nr][nc]||board[nr][nc][0]!==col))add(nr,nc);}
    if(col==='w'&&r===7&&c===4){
      if(castling.wK&&!board[7][5]&&!board[7][6])moves.push([7,6]);
      if(castling.wQ&&!board[7][3]&&!board[7][2]&&!board[7][1])moves.push([7,2]);
    }
    if(col==='b'&&r===0&&c===4){
      if(castling.bK&&!board[0][5]&&!board[0][6])moves.push([0,6]);
      if(castling.bQ&&!board[0][3]&&!board[0][2]&&!board[0][1])moves.push([0,2]);
    }
  }
  return moves;
}

function sqAttacked(r,c,byCol){
  for(let rr=0;rr<8;rr++)for(let cc=0;cc<8;cc++){
    const p=board[rr][cc];if(!p||p[0]!==byCol)continue;
    const pm=getPseudoMoves(rr,cc,p);
    if(pm.some(([tr,tc])=>tr===r&&tc===c))return true;
  }
  return false;
}

function isInCheck(col){
  let kr=-1,kc=-1;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(board[r][c]===col+'K'){kr=r;kc=c;}
  return sqAttacked(kr,kc,col==='w'?'b':'w');
}

function getAllLegalMoves(col){
  const all=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const p=board[r][c];if(!p||p[0]!==col)continue;
    getLegalMoves(r,c).forEach(m=>all.push([r,c,...m]));
  }
  return all;
}

/* ===== AI (minimax d=2) ===== */
function evalBoard(){
  const val={P:1,N:3,B:3.2,R:5,Q:9,K:0};
  let s=0;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const p=board[r][c];if(!p)continue;
    const v=val[p[1]]||0;
    s+=p[0]==='w'?v:-v;
  }
  return s;
}

function minimax(depth,alpha,beta,maxing){
  if(depth===0)return evalBoard();
  const col=maxing?'w':'b';
  const moves=getAllLegalMoves(col);
  if(!moves.length){
    // Мат — очень плохо для того, чей ход; пат — нейтрально (упрощённо)
    return isInCheck(col) ? (maxing?-9999:9999) : 0;
  }
  let best=maxing?-Infinity:Infinity;
  for(const [fr,fc,tr,tc] of moves){
    // Сохраняем полное состояние, чтобы корректно откатить
    const save=board[tr][tc];
    const epSave=enPassant;
    const castlingSave={...castling};
    board[tr][tc]=board[fr][fc];board[fr][fc]=null;
    enPassant=null; // упрощение: глубже en passant не учитываем
    const v=minimax(depth-1,alpha,beta,!maxing);
    board[fr][fc]=board[tr][tc];board[tr][tc]=save;
    enPassant=epSave;
    castling=castlingSave;
    if(maxing){best=Math.max(best,v);alpha=Math.max(alpha,v);}
    else{best=Math.min(best,v);beta=Math.min(beta,v);}
    if(beta<=alpha)break;
  }
  return best;
}

function aiMove(){
  if(gameOver||turn!=='b')return;
  const moves=getAllLegalMoves('b');
  if(!moves.length)return;
  let best=Infinity,bestMove=null;
  const shuffled=[...moves].sort(()=>Math.random()-.5);
  for(const [fr,fc,tr,tc] of shuffled){
    const save=board[tr][tc];
    const epSave=enPassant;
    const castlingSave={...castling};
    board[tr][tc]=board[fr][fc];board[fr][fc]=null;
    enPassant=null;
    const v=minimax(2,-Infinity,Infinity,true);
    board[fr][fc]=board[tr][tc];board[tr][tc]=save;
    enPassant=epSave;
    castling=castlingSave;
    if(v<best){best=v;bestMove=[fr,fc,tr,tc];}
  }
  if(bestMove){makeMove(...bestMove);renderBoard();}
}

/* ===== CLOCK ===== */
function startClock(){
  clockInterval=setInterval(()=>{
    if(gameOver)return;
    if(turn==='w'){whiteTime--;updateClock('time-white',whiteTime);}
    else{blackTime--;updateClock('time-black',blackTime);}
    if(whiteTime<=0||blackTime<=0){
      gameOver=true;clearInterval(clockInterval);
      updateStatus((whiteTime<=0?'Чёрные':'Белые')+' победили по времени!');
    }
  },1000);
}

function updateClock(id,t){
  const el=document.getElementById(id);
  const m=Math.floor(t/60),s=t%60;
  el.textContent=`${m}:${s.toString().padStart(2,'0')}`;
  el.style.color=t<30?'var(--red)':t<60?'var(--gold)':'var(--white)';
}

/* ===== UI HELPERS ===== */
function updateStatus(msg){document.getElementById('status-bar').innerHTML=msg;}

function renderMoves(){
  const ml=document.getElementById('move-list');
  ml.innerHTML='';
  const total = moveHistory.length;
  for(let i=0;i<total;i+=2){
    const row=document.createElement('div');
    row.className='move-row';
    const wMove = moveHistory[i] ? `<span data-idx="${i}">${moveHistory[i].notation}</span>` : '<span></span>';
    const bMove = moveHistory[i+1] ? `<span data-idx="${i+1}">${moveHistory[i+1].notation}</span>` : '<span></span>';
    row.innerHTML=`<span class="num">${i/2+1}.</span>${wMove}${bMove}`;
    ml.appendChild(row);
  }
  // Highlight last move
  if(total > 0) {
    const lastIdx = total - 1;
    const spans = ml.querySelectorAll('span[data-idx]');
    spans.forEach(s => {
      if(parseInt(s.dataset.idx) === lastIdx) s.classList.add('current-move');
    });
  }
  ml.scrollTop=ml.scrollHeight;
}

function updatePhase(){
  const total=moveHistory.length;
  const phase=total<10?'Дебют':total<30?'Миттельшпиль':'Эндшпиль';
  document.getElementById('stat-phase').textContent=phase;
  document.getElementById('stat-moves').textContent=Math.ceil(total/2);
}

function updateStats(){
  document.getElementById('stat-moves').textContent=Math.ceil(moveHistory.length/2);
  document.getElementById('stat-captured').textContent=capturedW.length+capturedB.length;
  document.getElementById('stat-accuracy').textContent='—';
  document.getElementById('stat-phase').textContent='Дебют';
}

const coachMessages = [
  ['wP','Хороший ход! Контроль центра — ключ к успеху в дебюте.','good'],
  ['wN','Конь развит! Помните: «Конь на краю — горе на краю».','good'],
  ['wB','Слон активирован. Следите за диагоналями!','good'],
  ['wQ','Ранний выход ферзя рискован — соперник может атаковать его темпами.','bad'],
  ['wR','Ладья в игре! Ставьте ладьи на открытые линии.','good'],
  ['bP','Чёрные борются за центр. Удерживайте свои пешки.',''],
  ['wK','Рокировка выполнена — ваш король в безопасности.','good'],
];
function provideCoachAdvice(piece,fr,fc,tr,tc,capture){
  const msgs=coachMessages.filter(m=>m[0]===piece);
  const accuracy=Math.floor(70+Math.random()*30);
  document.getElementById('stat-accuracy').textContent=accuracy+'%';
  if(msgs.length){
    const m=msgs[Math.floor(Math.random()*msgs.length)];
    document.getElementById('coach-box').innerHTML=
      `<span class="coach-msg ${m[2]}">${m[1]}</span><br><span style="color:var(--gray);font-size:10px">Точность хода: ${accuracy}%</span>`;
  }
}
function updateCoach(msg){document.getElementById('coach-box').innerHTML=`<span class="coach-msg">${msg}</span>`;}

function setMode(m,btn){
  gameMode=m;
  document.querySelectorAll('.mode-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  const names={ai:'Stockfish AI',friend:'Друг (локально)',blitz:'Блиц AI',puzzle:'Паззл'};
  document.getElementById('opponent-name').textContent=names[m];
  if(m==='blitz'){whiteTime=180;blackTime=180;}
  newGame();
}

function flipBoard(){
  flipped=!flipped;
  // Update coord labels
  const coordsLeft = document.getElementById('coords-left');
  if(coordsLeft) {
    const ranks = flipped ? ['1','2','3','4','5','6','7','8'] : ['8','7','6','5','4','3','2','1'];
    coordsLeft.innerHTML = ranks.map(r=>`<span>${r}</span>`).join('');
  }
  const coordsBottom = document.getElementById('coords-bottom');
  if(coordsBottom) {
    const files = flipped ? ['h','g','f','e','d','c','b','a'] : ['a','b','c','d','e','f','g','h'];
    coordsBottom.innerHTML = files.map(f=>`<span style="width:72px;text-align:center">${f}</span>`).join('');
  }
  renderBoard();
}
function resignGame(){if(gameOver)return;gameOver=true;clearInterval(clockInterval);updateStatus('⚑ Вы сдались. Чёрные победили.');}
function openPro(){document.getElementById('pro-modal').classList.add('open');}
function closePro(){document.getElementById('pro-modal').classList.remove('open');}

/* ===== TABS ===== */
function switchTab(name, btn){
  document.querySelectorAll('.tab-content').forEach(t=>{t.classList.remove('active');t.style.display='none';});
  document.querySelectorAll('nav button').forEach(b=>b.classList.remove('active'));
  const tab=document.getElementById('tab-'+name);
  tab.classList.add('active');
  tab.style.display='flex';
  btn.classList.add('active');
  if(name==='leaderboard')renderLeaderboard('Все');
  if(name==='shop')renderShop();
  if(name==='multi')renderMulti();
  if(name==='exercises')renderExercises('all');
}

/* ===== LEADERBOARD ===== */
const lbData=[
  {name:'AlmatyKing_91',city:'Алматы',rating:2340,wins:234,games:280,streak:12,flag:'🇰🇿'},
  {name:'Dosbol_Chess',city:'Астана',rating:2290,wins:189,games:230,streak:7,flag:'🇰🇿'},
  {name:'AltynPawn',city:'Алматы',rating:2180,wins:156,games:200,streak:3,flag:'🇰🇿'},
  {name:'Nursultan_GM',city:'Астана',rating:2150,wins:201,games:260,streak:5,flag:'🇰🇿'},
  {name:'ShymkentTiger',city:'Шымкент',rating:2090,wins:134,games:180,streak:0,flag:'🇰🇿'},
  {name:'Magnus2024',city:'World',rating:2847,wins:891,games:1000,streak:24,flag:'🇳🇴'},
  {name:'AtyrauOil',city:'Атырау',rating:1980,wins:98,games:140,streak:2,flag:'🇰🇿'},
  {name:'Hikaru_Fan',city:'World',rating:2720,wins:654,games:800,streak:11,flag:'🇺🇸'},
  {name:'QueenGambit_KZ',city:'Алматы',rating:1950,wins:87,games:130,streak:1,flag:'🇰🇿'},
  {name:'AlmatyRook',city:'Алматы',rating:1920,wins:76,games:120,streak:4,flag:'🇰🇿'},
];
function filterCity(city,btn){
  document.querySelectorAll('.city-tab').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  renderLeaderboard(city);
}
function renderLeaderboard(city){
  const data=city==='Все'?lbData:lbData.filter(p=>p.city===city);
  const sorted=[...data].sort((a,b)=>b.rating-a.rating);
  const body=document.getElementById('lb-body'); body.innerHTML='';
  sorted.forEach((p,i)=>{
    const rankIcon=i===0?'🥇':i===1?'🥈':i===2?'🥉':`<span class="rank-num">${i+1}</span>`;
    const wr=Math.round(p.wins/p.games*100);
    body.innerHTML+=`<tr>
      <td>${rankIcon}</td>
      <td><span class="player-flag">${p.flag}</span><span class="player-name">${p.name}</span></td>
      <td style="color:var(--gray)">${p.city}</td>
      <td><span class="rating-badge">${p.rating}</span></td>
      <td>${p.wins}/${p.games}</td>
      <td class="win-rate">${wr}%</td>
      <td class="streak">${p.streak>0?'🔥'+p.streak:'—'}</td>
    </tr>`;
  });
}

/* ===== SHOP ===== */
const skins=[
  {id:'classic',name:'Classic',desc:'Стандартные шахматные фигуры',preview:'♔',price:0,owned:true},
  {id:'neon',name:'Neon Glow',desc:'Светящиеся неоновые фигуры',preview:'♕',price:500,owned:false},
  {id:'wood',name:'Dark Wood',desc:'Тёмное дерево. Элегантность.',preview:'♖',price:750,owned:false},
  {id:'gold',name:'Altyn Gold',desc:'Золотые фигуры. Только Pro.',preview:'♗',price:0,owned:false,proOnly:true},
  {id:'pixel',name:'Pixel 8bit',desc:'Ретро пиксельный стиль',preview:'♘',price:300,owned:false},
  {id:'dark',name:'Dark Knight',desc:'Тёмный рыцарь. Только Pro.',preview:'♙',price:0,owned:false,proOnly:true},
];
function renderShop(){
  const grid=document.getElementById('shop-grid'); grid.innerHTML='';
  skins.forEach(s=>{
    grid.innerHTML+=`<div class="shop-card ${s.proOnly?'pro-only':''}">
      <div class="preview">${s.preview}</div>
      <div class="skin-name">${s.name}</div>
      <div class="skin-desc">${s.desc}</div>
      ${s.owned?'<div class="owned">✓ В коллекции</div>':
        s.proOnly?'<button class="btn primary" onclick="openPro()" style="width:100%">👑 Pro</button>':
        `<div class="price">💰 ${s.price} KZT</div><button class="btn" onclick="buySkin('${s.id}',${s.price})" style="width:100%;margin-top:6px">Купить</button>`}
    </div>`;
  });
}
function buySkin(id,price){alert(`Куплен скин "${id}" за ${price} KZT! (Демо)`);}

/* ===== MULTIPLAYER ===== */
function generateRoom(){
  const code=Math.random().toString(36).substr(2,8).toUpperCase();
  document.getElementById('room-code').textContent=code;
}
function copyLink(){
  const link=document.getElementById('invite-link').textContent;
  navigator.clipboard.writeText(link).then(()=>alert('Ссылка скопирована!'));
}
const liveGames=[
  {w:'AlmatyKing_91',b:'Dosbol_Chess',moves:24,time:'5+0'},
  {w:'ShymkentTiger',b:'QueenGambit_KZ',moves:11,time:'10+0'},
  {w:'AltynPawn',b:'AtyrauOil',moves:38,time:'3+2'},
];
function renderMulti(){
  generateRoom();
  const el=document.getElementById('live-games-list'); el.innerHTML='';
  liveGames.forEach(g=>{
    el.innerHTML+=`<div class="live-game-row">
      <span><span class="live-dot"></span></span>
      <span style="color:var(--white)">${g.w} <span style="color:var(--gray)">vs</span> ${g.b}</span>
      <span style="color:var(--gray)">Ход ${g.moves} · ${g.time}</span>
      <button class="btn" style="padding:3px 10px;font-size:10px" onclick="alert('Наблюдение за игрой!')">👁 Watch</button>
    </div>`;
  });
}

/* ===== PROMO TIMER ===== */
let promoSecs=707;
setInterval(()=>{
  promoSecs--;if(promoSecs<0)promoSecs=0;
  const el=document.getElementById('promo-timer');
  if(el)el.textContent=`${Math.floor(promoSecs/60)}:${(promoSecs%60).toString().padStart(2,'0')}`;
},1000);

/* ===========================
   EXERCISES SYSTEM
   =========================== */
const EXERCISES = [
  {
    id:'ex1',
    title:'Вилка конём',
    desc:'Белые могут выиграть фигуру вилкой коня. Найдите лучший ход!',
    category:'tactics',
    difficulty:'easy',
    hint:'Конь на e5 атакует одновременно двух фигур противника.',
    turnToMove:'w',
    // FEN-like position encoded as array [row][col]
    position: (() => {
      const b = Array(8).fill(null).map(()=>Array(8).fill(null));
      b[7][4]='wK'; b[0][4]='bK';
      b[5][3]='wN'; // white knight d3
      b[3][2]='bR'; // black rook c5
      b[3][6]='bR'; // black rook g5
      b[6][4]='wP'; b[1][4]='bP';
      return b;
    })(),
    solution: [[5,3,3,4]], // Nd3-e5 (row 5, col 3) -> (row 3, col 4)
    aiMoves: [
      // After Nd5xe5-fork, black tries to save a rook
      ([bd]) => {
        // Black moves king away
        return [0,4,0,3];
      }
    ]
  },
  {
    id:'ex2',
    title:'Мат в 1 ход',
    desc:'Белые делают мат за один ход. Найдите его!',
    category:'checkmate',
    difficulty:'easy',
    hint:'Ферзь h5 может объявить мат.',
    turnToMove:'w',
    position: (() => {
      const b = Array(8).fill(null).map(()=>Array(8).fill(null));
      b[0][4]='bK';
      b[7][4]='wK';
      b[3][7]='wQ'; // Qh5
      b[1][5]='wB'; // Bf7
      b[0][3]='bP'; b[0][5]='bP';
      return b;
    })(),
    solution: [[3,7,1,5]], // Qh5xf7#
    aiMoves: []
  },
  {
    id:'ex3',
    title:'Миттельшпиль: атака',
    desc:'Позиция из середины игры. Белые должны выиграть. Вы продолжаете за белых, ИИ играет за чёрных.',
    category:'middlegame',
    difficulty:'medium',
    hint:'Атакуйте короля противника — он слабо защищён.',
    turnToMove:'w',
    position: (() => {
      const b = Array(8).fill(null).map(()=>Array(8).fill(null));
      // Mid-game position
      b[0][6]='bK';
      b[1][5]='bP'; b[1][6]='bP'; b[1][7]='bP';
      b[0][5]='bR'; b[0][0]='bR';
      b[2][3]='bB'; b[1][2]='bN';
      b[0][3]='bQ';
      b[7][4]='wK';
      b[6][4]='wP'; b[6][3]='wP'; b[6][6]='wP'; b[6][7]='wP';
      b[5][5]='wN'; b[5][2]='wB';
      b[7][0]='wR'; b[4][0]='wR';
      b[7][3]='wQ';
      return b;
    })(),
    solution: null, // Free play — win by checkmate or material
    aiMoves: null   // full AI
  },
  {
    id:'ex4',
    title:'Эндшпиль: Пешка в ферзи',
    desc:'Проведите пешку в ферзи! Белые начинают. ИИ играет за чёрных.',
    category:'endgame',
    difficulty:'medium',
    hint:'Продвигайте проходную пешку, король должен её поддержать.',
    turnToMove:'w',
    position: (() => {
      const b = Array(8).fill(null).map(()=>Array(8).fill(null));
      b[4][4]='wK'; b[3][4]='wP'; // white king e4, pawn e5
      b[2][3]='bK'; // black king d6
      return b;
    })(),
    solution: null,
    aiMoves: null
  },
  {
    id:'ex5',
    title:'Мат в 2 хода',
    desc:'Белые дают мат в 2 хода. Найдите последовательность!',
    category:'checkmate',
    difficulty:'hard',
    hint:'Сначала шах ладьёй, затем мат ферзём.',
    turnToMove:'w',
    position: (() => {
      const b = Array(8).fill(null).map(()=>Array(8).fill(null));
      b[0][7]='bK';
      b[1][7]='bP'; b[1][6]='bP';
      b[7][4]='wK';
      b[2][7]='wR'; // Rh6
      b[3][5]='wQ'; // Qf5
      return b;
    })(),
    solution: [[2,7,1,7],[3,5,1,7]], // Rxh7+ Kxh7, Qf5-h7#
    aiMoves: [([bd])=>[0,7,1,7]] // King takes rook
  },
  {
    id:'ex6',
    title:'Дебют: Сицилианская защита',
    desc:'Разыграйте дебют за белых — сицилианская защита. Попробуйте захватить центр!',
    category:'opening',
    difficulty:'easy',
    hint:'Ход 1.e4 — начало сицилианской. Чёрные ответили 1...c5.',
    turnToMove:'w',
    position: (() => {
      const b = Array(8).fill(null).map(()=>Array(8).fill(null));
      const order = ['R','N','B','Q','K','B','N','R'];
      for(let c=0;c<8;c++){b[0][c]='b'+order[c];b[1][c]='bP';b[6][c]='wP';b[7][c]='w'+order[c];}
      // After 1.e4 c5
      b[6][4]=null; b[4][4]='wP';
      b[1][2]=null; b[3][2]='bP';
      return b;
    })(),
    solution: null,
    aiMoves: null
  },
];

let currentExercise = null;
let exBoard = [];
let exTurn = 'w';
let exMoveHistory = [];
let exGameOver = false;
let exEnPassant = null;
let exCastling = {wK:true,wQ:true,bK:true,bQ:true};
let exSelected = null;
let exLastMove = null;
let exSolvedList = [];
let exSolutionStep = 0;

function filterExercises(cat, btn) {
  document.querySelectorAll('.ex-filter-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  renderExercises(cat);
}

function renderExercises(cat) {
  const grid = document.getElementById('ex-grid');
  grid.innerHTML = '';
  const filtered = cat==='all' ? EXERCISES : EXERCISES.filter(e=>e.category===cat);
  filtered.forEach(ex => {
    const solved = exSolvedList.includes(ex.id);
    const card = document.createElement('div');
    card.className = `ex-card difficulty-${ex.difficulty}`;
    card.onclick = () => openExercise(ex.id);

    // Mini board preview
    let boardHTML = '<div class="ex-board-mini">';
    for(let r=0;r<8;r++) for(let c=0;c<8;c++) {
      const color = (r+c)%2===0 ? 'light' : 'dark';
      const p = ex.position[r][c];
      const pClass = p ? (p[0]==='b' ? 'piece-black' : 'piece-white') : '';
      boardHTML += `<div class="ex-sq ${color}">${p ? `<span class="${pClass}">${PIECES[p]}</span>` : ''}</div>`;
    }
    boardHTML += '</div>';

    const diffLabels = {easy:'Лёгкий',medium:'Средний',hard:'Сложный',expert:'Эксперт'};
    card.innerHTML = `
      ${boardHTML}
      <div class="ex-title">${ex.title}</div>
      <div class="ex-desc">${ex.desc}</div>
      <div class="ex-meta">
        <span class="ex-diff ${ex.difficulty}">${diffLabels[ex.difficulty]}</span>
        <span class="ex-solved ${solved?'done':''}">${solved?'✓ Решено':'Не решено'}</span>
      </div>
    `;
    grid.appendChild(card);
  });
}

function openExercise(id) {
  currentExercise = EXERCISES.find(e=>e.id===id);
  if(!currentExercise) return;

  // Deep copy board
  exBoard = currentExercise.position.map(r=>[...r]);
  exTurn = currentExercise.turnToMove;
  exMoveHistory = [];
  exGameOver = false;
  exEnPassant = null;
  exCastling = {wK:true,wQ:true,bK:true,bQ:true};
  exSelected = null;
  exLastMove = null;
  exSolutionStep = 0;

  document.getElementById('ex-modal-title').textContent = currentExercise.title;
  document.getElementById('ex-modal-desc').textContent = currentExercise.desc;
  document.getElementById('ex-hint-box').classList.remove('visible');
  document.getElementById('ex-hint-text').textContent = currentExercise.hint;
  document.getElementById('ex-status-msg').className = 'ex-status-msg';
  document.getElementById('ex-status-msg').textContent = '';
  document.getElementById('ex-ai-thinking').classList.remove('visible');

  updateExTurnIndicator();
  renderExBoard();
  setupExBoardClicks();

  document.getElementById('ex-modal').classList.add('open');
}

function updateExTurnIndicator() {
  const dot = document.getElementById('ex-turn-dot');
  const text = document.getElementById('ex-turn-text');
  dot.className = 'turn-dot ' + (exTurn==='w'?'white':'black');
  text.textContent = exTurn==='w' ? 'Ход белых' : 'Ход чёрных';
}

function renderExBoard() {
  const b = document.getElementById('ex-board');
  b.innerHTML = '';
  for(let r=0;r<8;r++) {
    for(let c=0;c<8;c++) {
      const sq = document.createElement('div');
      sq.className = 'sq ' + ((r+c)%2===0?'light':'dark');
      sq.dataset.r = r; sq.dataset.c = c;
      sq.style.width = '56px'; sq.style.height = '56px'; sq.style.fontSize = '36px';

      if(exSelected && exSelected[0]===r && exSelected[1]===c) sq.classList.add('selected');
      if(exLastMove && ((exLastMove[0]===r&&exLastMove[1]===c)||(exLastMove[2]===r&&exLastMove[3]===c)))
        sq.classList.add('last-move');

      const p = exBoard[r][c];
      if(p) {
        const span = document.createElement('span');
        span.className = 'piece ' + (p[0]==='b'?'piece-black':'piece-white');
        span.textContent = PIECES[p];
        sq.appendChild(span);
      }

      if(exSelected) {
        const moves = getExLegalMoves(exSelected[0], exSelected[1]);
        if(moves.some(m=>m[0]===r&&m[1]===c)) {
          sq.classList.add(p?'legal-capture':'legal');
        }
      }
      b.appendChild(sq);
    }
  }
}

function setupExBoardClicks() {
  const b = document.getElementById('ex-board');
  b.onclick = (e) => {
    const sq = e.target.closest('.sq');
    if(!sq || exGameOver) return;
    if(exTurn !== currentExercise.turnToMove) return; // Only player's turn
    const r = parseInt(sq.dataset.r);
    const c = parseInt(sq.dataset.c);
    handleExClick(r, c);
  };
}

function handleExClick(r, c) {
  const p = exBoard[r][c];
  if(exSelected) {
    const moves = getExLegalMoves(exSelected[0], exSelected[1]);
    const mv = moves.find(m=>m[0]===r&&m[1]===c);
    if(mv) {
      exMakeMove(exSelected[0], exSelected[1], r, c);
      exSelected = null;
    } else if(p && p[0]===exTurn) {
      exSelected = [r, c];
    } else {
      exSelected = null;
    }
  } else {
    if(p && p[0]===exTurn) exSelected = [r, c];
  }
  renderExBoard();
}

function exMakeMove(fr, fc, tr, tc, promo) {
  const piece = exBoard[fr][fc];
  const target = exBoard[tr][tc];

  // En passant
  if(piece==='wP'&&exEnPassant&&tr===exEnPassant[0]&&tc===exEnPassant[1]) exBoard[tr+1][tc]=null;
  if(piece==='bP'&&exEnPassant&&tr===exEnPassant[0]&&tc===exEnPassant[1]) exBoard[tr-1][tc]=null;

  // Castling
  if(piece==='wK'&&fr===7&&fc===4){
    if(tc===6){exBoard[7][5]='wR';exBoard[7][7]=null;}
    if(tc===2){exBoard[7][3]='wR';exBoard[7][0]=null;}
  }
  if(piece==='bK'&&fr===0&&fc===4){
    if(tc===6){exBoard[0][5]='bR';exBoard[0][7]=null;}
    if(tc===2){exBoard[0][3]='bR';exBoard[0][0]=null;}
  }

  exEnPassant = null;
  if(piece==='wP'&&fr===6&&tr===4) exEnPassant=[5,fc];
  if(piece==='bP'&&fr===1&&tr===3) exEnPassant=[2,fc];

  exBoard[tr][tc] = piece;
  exBoard[fr][fc] = null;
  if(piece==='wP'&&tr===0) exBoard[tr][tc] = promo||'wQ';
  if(piece==='bP'&&tr===7) exBoard[tr][tc] = promo||'bQ';

  exLastMove = [fr, fc, tr, tc];
  exMoveHistory.push([fr,fc,tr,tc]);
  exTurn = exTurn==='w'?'b':'w';
  updateExTurnIndicator();

  // Check solution
  checkExSolution(fr, fc, tr, tc);

  // Trigger AI if needed
  if(!exGameOver) {
    const useFullAI = !currentExercise.solution;
    if(useFullAI) {
      // full minimax AI on exBoard
      if(exTurn !== currentExercise.turnToMove) {
        setTimeout(exAiMove, 600);
      }
    } else {
      // scripted AI response
      const step = exMoveHistory.length - 1;
      if(currentExercise.aiMoves && currentExercise.aiMoves[step-1]) {
        setTimeout(()=>{
          const aiMv = currentExercise.aiMoves[step-1]([exBoard]);
          if(aiMv) {
            exMakeMove(...aiMv);
            renderExBoard();
          }
        }, 600);
      }
    }
  }
}

function checkExSolution(fr, fc, tr, tc) {
  if(!currentExercise.solution) {
    // Free play — check for checkmate
    const oppTurn = exTurn;
    if(exIsInCheck(oppTurn)) {
      if(exGetAllLegal(oppTurn).length===0) {
        exGameOver = true;
        if(!exSolvedList.includes(currentExercise.id)) exSolvedList.push(currentExercise.id);
        showExStatus('correct','🎉 Отлично! Вы поставили мат!');
      }
    }
    return;
  }
  const step = exSolutionStep;
  const sol = currentExercise.solution[step];
  if(!sol) return;
  if(fr===sol[0]&&fc===sol[1]&&tr===sol[2]&&tc===sol[3]) {
    exSolutionStep++;
    if(exSolutionStep >= currentExercise.solution.length) {
      exGameOver = true;
      if(!exSolvedList.includes(currentExercise.id)) exSolvedList.push(currentExercise.id);
      showExStatus('correct', '✅ Правильно! Упражнение выполнено!');
    } else {
      showExStatus('correct', '✓ Верный ход! Продолжайте...');
      setTimeout(()=>{ document.getElementById('ex-status-msg').className='ex-status-msg'; },1500);
    }
  } else {
    exSolutionStep = 0;
    showExStatus('wrong', '✗ Неверный ход. Попробуйте ещё раз!');
    setTimeout(()=>{
      document.getElementById('ex-status-msg').className='ex-status-msg';
      // Undo last move
      exBoard = currentExercise.position.map(r=>[...r]);
      // Re-apply correct moves up to step
      exMoveHistory = [];
      exTurn = currentExercise.turnToMove;
      exLastMove = null;
      updateExTurnIndicator();
      renderExBoard();
    }, 1200);
  }
}

function showExStatus(type, msg) {
  const el = document.getElementById('ex-status-msg');
  el.className = 'ex-status-msg ' + type;
  el.textContent = msg;
}

function exAiMove() {
  if(exGameOver) return;
  const thinking = document.getElementById('ex-ai-thinking');
  thinking.classList.add('visible');
  setTimeout(()=>{
    thinking.classList.remove('visible');
    // Minimax on exBoard
    const moves = exGetAllLegal(exTurn);
    if(!moves.length){exGameOver=true;return;}
    // Simple random for exercises (lighter)
    const m = moves[Math.floor(Math.random()*moves.length)];
    exMakeMove(...m);
    renderExBoard();
  }, 800 + Math.random()*400);
}

// Exercise move generation (mirrors main engine but uses exBoard)
function getExLegalMoves(r, c) {
  const piece = exBoard[r][c]; if(!piece)return[];
  const pseudo = exGetPseudo(r, c, piece);
  return pseudo.filter(([tr,tc])=>{
    const save=exBoard[tr][tc]; const ep=exEnPassant;
    exBoard[tr][tc]=piece; exBoard[r][c]=null;
    let cap=null;
    if(piece==='wP'&&ep&&tr===ep[0]&&tc===ep[1]){cap=exBoard[tr+1][tc];exBoard[tr+1][tc]=null;}
    if(piece==='bP'&&ep&&tr===ep[0]&&tc===ep[1]){cap=exBoard[tr-1][tc];exBoard[tr-1][tc]=null;}
    const check=exIsInCheck(piece[0]);
    exBoard[r][c]=piece; exBoard[tr][tc]=save;
    if(piece==='wP'&&ep&&tr===ep[0]&&tc===ep[1]&&cap)exBoard[tr+1][tc]=cap;
    if(piece==='bP'&&ep&&tr===ep[0]&&tc===ep[1]&&cap)exBoard[tr-1][tc]=cap;
    return !check;
  });
}

function exGetPseudo(r, c, piece) {
  const col=piece[0],type=piece[1],moves=[];
  const add=(tr,tc)=>{if(tr>=0&&tr<8&&tc>=0&&tc<8)moves.push([tr,tc]);};
  const slide=(dr,dc)=>{let nr=r+dr,nc=c+dc;while(nr>=0&&nr<8&&nc>=0&&nc<8){if(exBoard[nr][nc]){if(exBoard[nr][nc][0]!==col)moves.push([nr,nc]);break;}moves.push([nr,nc]);nr+=dr;nc+=dc;};};
  const opp=col==='w'?'b':'w';
  if(type==='P'){
    const dir=col==='w'?-1:1,start=col==='w'?6:1;
    if(r+dir>=0&&r+dir<8&&!exBoard[r+dir][c])moves.push([r+dir,c]);
    if(r===start&&!exBoard[r+dir][c]&&!exBoard[r+2*dir][c])moves.push([r+2*dir,c]);
    for(const dc of[-1,1])if(c+dc>=0&&c+dc<8){
      if(exBoard[r+dir]&&exBoard[r+dir][c+dc]&&exBoard[r+dir][c+dc][0]===opp)moves.push([r+dir,c+dc]);
      if(exEnPassant&&r+dir===exEnPassant[0]&&c+dc===exEnPassant[1])moves.push([r+dir,c+dc]);
    }
  }
  if(type==='N'){for(const[dr,dc]of[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){const nr=r+dr,nc=c+dc;if(nr>=0&&nr<8&&nc>=0&&nc<8&&(!exBoard[nr][nc]||exBoard[nr][nc][0]!==col))add(nr,nc);}}
  if(type==='B'||type==='Q'){for(const[dr,dc]of[[-1,-1],[-1,1],[1,-1],[1,1]])slide(dr,dc);}
  if(type==='R'||type==='Q'){for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]])slide(dr,dc);}
  if(type==='K'){
    for(const[dr,dc]of[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]){const nr=r+dr,nc=c+dc;if(nr>=0&&nr<8&&nc>=0&&nc<8&&(!exBoard[nr][nc]||exBoard[nr][nc][0]!==col))add(nr,nc);}
  }
  return moves;
}

function exIsInCheck(col){
  let kr=-1,kc=-1;
  for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(exBoard[r][c]===col+'K'){kr=r;kc=c;}
  if(kr===-1)return false;
  const opp=col==='w'?'b':'w';
  for(let rr=0;rr<8;rr++)for(let cc=0;cc<8;cc++){
    const p=exBoard[rr][cc];if(!p||p[0]!==opp)continue;
    if(exGetPseudo(rr,cc,p).some(([tr,tc])=>tr===kr&&tc===kc))return true;
  }
  return false;
}

function exGetAllLegal(col){
  const all=[];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const p=exBoard[r][c];if(!p||p[0]!==col)continue;
    getExLegalMoves(r,c).forEach(m=>all.push([r,c,...m]));
  }
  return all;
}

function showExHint(){document.getElementById('ex-hint-box').classList.add('visible');}
function closeExModal(){
  document.getElementById('ex-modal').classList.remove('open');
  if(currentUser) saveLocal();
  // Берём активный фильтр из data-атрибута, чтобы рус. метка не ломала renderExercises
  const activeBtn = document.querySelector('.ex-filter-btn.active');
  const cat = activeBtn?.dataset.cat || 'all';
  renderExercises(cat);
}
function resetExercise(){if(currentExercise)openExercise(currentExercise.id);}

/* ===========================
   FIREBASE + AUTH + CLOUD DB
   ===========================
   КАК ПОДКЛЮЧИТЬ:
   1. Зайди на https://console.firebase.google.com
   2. Создай проект "ChessKZ"
   3. Добавь Web App, скопируй конфиг ниже
   4. Включи Authentication → Email/Password
   5. Включи Firestore Database (режим test)
   6. Задеплой index.html на GitHub Pages
   =========================== */

// Используем Firebase compat SDK, который подключён в index.html через <script src=...>
// (никаких ESM-импортов — иначе браузер не разрешит "firebase/app").
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAd1oy80sUNLO8bXIiEm1ijnfcEkX3m1eg",
  authDomain: "chessgame-51b1f.firebaseapp.com",
  projectId: "chessgame-51b1f",
  storageBucket: "chessgame-51b1f.firebasestorage.app",
  messagingSenderId: "747930896689",
  appId: "1:747930896689:web:002f973ef145d226b08810",
  measurementId: "G-6F5PSN3L20"
};

let firebaseApp = null, fbAuth = null, fbDb = null;
let currentUser = null; // {uid, email, username, coins, solvedExercises, gamesPlayed}

function initFirebase() {
  try {
    if (typeof firebase !== 'undefined' && firebase.initializeApp) {
      firebaseApp = firebase.initializeApp(FIREBASE_CONFIG);
      fbAuth = firebase.auth();
      fbDb = firebase.firestore();
      fbAuth.onAuthStateChanged(onAuthChange);
      setSyncStatus('online');
    } else {
      // Firebase SDK не загрузился — используем localStorage
      setSyncStatus('offline');
      loadLocalUser();
    }
  } catch(e) {
    console.warn('Firebase init failed:', e);
    setSyncStatus('offline');
    loadLocalUser();
  }
}

function setSyncStatus(status) {
  const dot = document.getElementById('sync-dot');
  const txt = document.getElementById('sync-text');
  if(!dot) return;
  dot.className = 'sync-dot ' + (status==='offline'?'offline':status==='syncing'?'syncing':'');
  txt.textContent = status==='offline'?'Локально':status==='syncing'?'Синхр...':'Облако ✓';
}

function onAuthChange(user) {
  if(user) {
    loadUserFromDb(user);
  } else {
    showAuthScreen();
  }
}

async function loadUserFromDb(firebaseUser) {
  try {
    setSyncStatus('syncing');
    const doc = await fbDb.collection('users').doc(firebaseUser.uid).get();
    if(doc.exists) {
      currentUser = { uid: firebaseUser.uid, email: firebaseUser.email, ...doc.data() };
    } else {
      // First login — create profile
      currentUser = {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        username: firebaseUser.displayName || firebaseUser.email.split('@')[0],
        coins: 1240,
        rating: 1200,
        solvedExercises: [],
        gamesPlayed: 0,
        wins: 0,
        createdAt: new Date().toISOString()
      };
      await fbDb.collection('users').doc(firebaseUser.uid).set(currentUser);
    }
    setSyncStatus('online');
    applyUser();
    hideAuthScreen();
  } catch(e) {
    console.warn('DB load error:', e);
    setSyncStatus('offline');
    hideAuthScreen();
  }
}

async function syncToCloud() {
  if(!currentUser || !fbDb) { alert('Облако не подключено. Проверьте конфиг Firebase.'); return; }
  try {
    setSyncStatus('syncing');
    currentUser.solvedExercises = exSolvedList;
    await fbDb.collection('users').doc(currentUser.uid).update({
      solvedExercises: exSolvedList,
      coins: parseInt(document.getElementById('user-coins').textContent.replace(',','')),
      gamesPlayed: currentUser.gamesPlayed || 0,
      lastSeen: new Date().toISOString()
    });
    setSyncStatus('online');
    alert('☁️ Данные сохранены в облаке!');
  } catch(e) {
    setSyncStatus('offline');
    alert('Ошибка синхронизации: ' + e.message);
  }
}

/* === LOCAL STORAGE FALLBACK === */
function saveLocal() {
  if(!currentUser) return;
  currentUser.solvedExercises = exSolvedList;
  localStorage.setItem('chesskz_user', JSON.stringify(currentUser));
}

function loadLocalUser() {
  const raw = localStorage.getItem('chesskz_user');
  if(raw) {
    try {
      currentUser = JSON.parse(raw);
      exSolvedList = currentUser.solvedExercises || [];
      applyUser();
      hideAuthScreen();
      return;
    } catch(e) {}
  }
  // No saved user — show auth
  showAuthScreen();
}

function applyUser() {
  if(!currentUser) return;
  exSolvedList = currentUser.solvedExercises || [];
  // Update header
  const btn = document.getElementById('user-avatar-btn');
  if(btn) btn.textContent = (currentUser.username||'?')[0].toUpperCase();
  document.getElementById('dd-username').textContent = currentUser.username || 'Игрок';
  document.getElementById('dd-email').textContent = currentUser.email || '';
  document.getElementById('user-coins').textContent = (currentUser.coins||1240).toLocaleString();
  // Update leaderboard with real user
  updateLbWithUser();
}

function updateLbWithUser() {
  if(!currentUser) return;
  // Remove existing entry for this user if any
  const idx = lbData.findIndex(p=>p.name===currentUser.username);
  const entry = {
    name: currentUser.username||'Игрок',
    city: 'Алматы', rating: currentUser.rating||1200,
    wins: currentUser.wins||0, games: Math.max(currentUser.gamesPlayed||0,1),
    streak: 0, flag: '🇰🇿'
  };
  if(idx>=0) lbData[idx]=entry; else lbData.push(entry);
}

/* === AUTH UI === */
function showAuthScreen() { document.getElementById('auth-screen').classList.remove('hidden'); }
function hideAuthScreen() { document.getElementById('auth-screen').classList.add('hidden'); }

function switchAuthTab(tab, btn) {
  document.querySelectorAll('.auth-tab-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('auth-login-form').style.display = tab==='login'?'block':'none';
  document.getElementById('auth-register-form').style.display = tab==='register'?'block':'none';
}

async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pass = document.getElementById('login-password').value;
  const msg = document.getElementById('login-msg');
  msg.textContent = '';
  if(!email||!pass){msg.textContent='Заполните все поля';return;}

  if(fbAuth) {
    try {
      msg.className='auth-success'; msg.textContent='Входим...';
      await fbAuth.signInWithEmailAndPassword(email, pass);
    } catch(e) {
      msg.className='auth-error';
      msg.textContent = e.code==='auth/wrong-password'?'Неверный пароль':
                        e.code==='auth/user-not-found'?'Пользователь не найден':
                        e.message;
    }
  } else {
    // localStorage fallback
    const raw = localStorage.getItem('chesskz_user');
    if(raw) {
      const u = JSON.parse(raw);
      if(u.email===email) {
        currentUser = u;
        applyUser();
        hideAuthScreen();
      } else {
        msg.className='auth-error'; msg.textContent='Пользователь не найден';
      }
    } else {
      msg.className='auth-error'; msg.textContent='Нет подключения к Firebase. Войдите как гость.';
    }
  }
}

async function doRegister() {
  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const pass = document.getElementById('reg-password').value;
  const msg = document.getElementById('reg-msg');
  msg.textContent='';
  if(!username||!email||!pass){msg.textContent='Заполните все поля';return;}
  if(pass.length<6){msg.textContent='Пароль минимум 6 символов';return;}

  if(fbAuth) {
    try {
      msg.className='auth-success'; msg.textContent='Создаём аккаунт...';
      const cred = await fbAuth.createUserWithEmailAndPassword(email, pass);
      await cred.user.updateProfile({displayName: username});
      // onAuthStateChanged will fire and call loadUserFromDb
    } catch(e) {
      msg.className='auth-error';
      msg.textContent = e.code==='auth/email-already-in-use'?'Email уже используется':
                        e.code==='auth/invalid-email'?'Неверный email':e.message;
    }
  } else {
    // localStorage fallback
    currentUser = {
      uid: 'local_' + Date.now(),
      email, username,
      coins: 1240, rating: 1200,
      solvedExercises: [], gamesPlayed: 0, wins: 0,
      createdAt: new Date().toISOString()
    };
    saveLocal();
    applyUser();
    hideAuthScreen();
  }
}

function doGuest() {
  currentUser = {
    uid: 'guest_' + Date.now(),
    email: 'guest@chesskz',
    username: 'Гость_' + Math.floor(Math.random()*9999),
    coins: 500, rating: 1000,
    solvedExercises: [], gamesPlayed: 0, wins: 0,
    isGuest: true
  };
  applyUser();
  hideAuthScreen();
}

function doLogout() {
  document.getElementById('user-dropdown').classList.remove('open');
  if(fbAuth && !currentUser?.isGuest) {
    fbAuth.signOut();
  } else {
    currentUser = null;
    showAuthScreen();
  }
}

function toggleUserDropdown() {
  document.getElementById('user-dropdown').classList.toggle('open');
}
// Close dropdown on outside click
document.addEventListener('click', e=>{
  if(!e.target.closest('#user-avatar-btn')&&!e.target.closest('#user-dropdown'))
    document.getElementById('user-dropdown')?.classList.remove('open');
});

// Auto-save to localStorage every 30s
setInterval(()=>{ if(currentUser && !currentUser.isGuest) saveLocal(); }, 30000);

/* ===== INIT ===== */

// 1) Сначала экспортируем все функции в глобальную область,
//    чтобы кнопки с onclick="..." работали даже если ниже что-то упадёт.
window.doGuest = doGuest;
window.switchAuthTab = switchAuthTab;
window.doLogin = doLogin;
window.doRegister = doRegister;
window.switchTab = switchTab;
window.setMode = setMode;
window.flipBoard = flipBoard;
window.resignGame = resignGame;
window.openPro = openPro;
window.closePro = closePro;
window.filterCity = filterCity;
window.filterExercises = filterExercises;
window.openExercise = openExercise;
window.showExHint = showExHint;
window.closeExModal = closeExModal;
window.resetExercise = resetExercise;
window.syncToCloud = syncToCloud;
window.doLogout = doLogout;
window.toggleUserDropdown = toggleUserDropdown;
window.generateRoom = generateRoom;
window.copyLink = copyLink;
window.buySkin = buySkin;
window.newGame = newGame;

// 2) Теперь стартуем — каждое действие в своём try/catch,
//    чтобы поломка одного не убивала другое.
try { initFirebase(); }
catch(e) { console.error('initFirebase упал:', e); setSyncStatus && setSyncStatus('offline'); }

try { newGame(); }
catch(e) { console.error('newGame упал:', e); }