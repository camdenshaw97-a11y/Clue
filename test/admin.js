'use strict';
/* The admin panel, pausing, the captain's settings and the recap, over real connections. Part of `npm test`. */
process.env.ADMIN_PIN = '2468';
const assert = require('assert');
const WebSocket = require('ws');
const { server, rooms, packRoom, restoreRoom, pushAll } = require('../server');
let checks = 0;
const ok = (v, what) => { checks++; assert.ok(v, what); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function client(port, first) {
  return new Promise(res => {
    const ws = new WebSocket('ws://localhost:' + port + '/ws'), c = { ws, all: [], s: null, last: t => c.all.filter(m => m.t === t).pop() };
    c.send = async m => { ws.send(JSON.stringify(m)); await wait(40); };
    ws.on('message', d => { const m = JSON.parse(d); c.all.push(m); if (m.t === 'state') c.s = m.s; });
    ws.on('open', async () => { await c.send(first); res(c); });
  });
}
(async () => {
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const tv = await client(port, { t: 'create' }), code = tv.last('created').code, room = rooms.get(code);
  const a = await client(port, { t: 'join', code, name: 'ANN' }), b = await client(port, { t: 'join', code, name: 'BOB' }), c = await client(port, { t: 'join', code, name: 'CAT' });
  const id = x => x.s.me.id, todo = () => c.s.adm.controls.map(x => x.a), act = x => c.send({ t: 'a_do', a: x });

  // the lobby: the captain's phone sets up the case, nobody else's does
  await b.send({ t: 'h', a: 'settings', turnSecs: 60 }); ok(room.settings.turnSecs !== 60, 'only the captain sets the game');
  await a.send({ t: 'h', a: 'settings', turnSecs: 60, theme: 'vegas', dice: 1, notes: 'full' }); ok(tv.s.settings.turnSecs === 60 && tv.s.settings.dice === 1 && tv.s.settings.notes === 'full', 'the captain can');
  await a.send({ t: 'h', a: 'addBot' }); const bot = a.s.players.find(p => p.bot); ok(bot, 'and add a bot');
  await a.send({ t: 'h', a: 'botLevel', id: bot.id, level: 5 }); ok(a.s.players.find(p => p.bot).level === 5, 'and set how good it is');
  await a.send({ t: 'h', a: 'removeBot', id: bot.id }); ok(!a.s.players.some(p => p.bot), 'and send it home');

  // locked until the PIN is right
  await b.send({ t: 'a_kick', id: id(a) }); ok(room.players.has(id(a)) && !b.s.adm.on, 'no PIN, no powers');
  await c.send({ t: 'adminPin', pin: '1111' }); ok(c.last('adminNo') && !c.s.adm.on, 'wrong PIN');
  await c.send({ t: 'adminPin', pin: '2468' }); ok(c.last('adminOk') && c.s.adm.on, 'the right PIN unlocks');
  ok(!JSON.stringify(tv.s).includes('2468') && !('adm' in tv.s) && !b.s.adm.on, 'and nobody else');
  await c.send({ t: 'a_host', id: id(b) }); ok(b.s.me.isCaptain && !a.s.me.isCaptain, 'hand the captaincy over');

  // a game under way: skip the story, Ann to roll
  await act('start'); const g = room.game; ok(g && c.s.phase === 'intro' && todo().includes('skipIntro'), 'start');
  await act('skipIntro'); ok(g.phase === 'turn' && g.cur === id(a), 'skip the story');

  // pause: the clock stands still, taps do nothing but the notebook still works, resume carries on
  await a.send({ t: 'pause', on: true }); ok(!a.s.paused, 'players can’t pause');
  await b.send({ t: 'pause', on: true }); const left = a.s.game.clock.left, time = a.s.game.elapsed;
  ok(a.s.paused && tv.s.paused && !room.timer, 'the captain can');
  await wait(250); await a.send({ t: 'roll' }); await b.send({ t: 'h', a: 'start' }); ok(g.phase === 'turn' && !g.turn.rolled, 'taps wait while paused');
  await a.send({ t: 'note', c: 'S0', p: id(b), m: '?' }); ok(g.players[id(a)].notes.S0[id(b)] === '?', 'the notebook can still be marked');
  await a.send({ t: 'chat', to: id(b), text: 'brb' }); ok(Math.abs(a.s.game.clock.left - left) < 2 && Math.abs(a.s.game.elapsed - time) < 2, 'both clocks hold');
  { // a paused game comes back paused
    const blob = packRoom(room), token = room.adminToken; rooms.delete(code);
    const back = restoreRoom(blob, code, token, 0); ok(back && back.paused && back.players.get(id(c)).admin && back.leader === id(b), 'a restart keeps it paused');
    ok(Math.abs(back.game.clock.at - back.paused.at - left) < 5, 'with the same time left');
    clearTimeout(back.tidyTimer); rooms.set(code, room);
  }
  await b.send({ t: 'pause', on: false }); ok(!a.s.paused && a.s.game.clock.left > left - 400 && a.s.game.elapsed < time + 400 && room.timer, 'and it picks up where it was');

  // the buttons follow the moment
  await act('auto'); ok(g.turn.rolled, 'play for someone who’s away');
  clearTimeout(room.timer); g.phase = 'turn'; g.cur = id(a); pushAll(room); await wait(40);
  await act('skip'); ok(g.cur !== id(a) && g.phase === 'turn', 'or end their turn');

  // a suggestion that Bob has to answer: the card he shows stays secret until the end
  clearTimeout(room.timer); const card = g.hands[id(b)][0], at = { S: 0, W: 0, R: 0 }; at[card[0]] = Number(card.slice(1));
  g.clock = null; g.phase = 'suggest'; g.sugg = { by: id(a), s: 'S' + at.S, w: 'W' + at.W, r: 'R' + at.R, ask: [id(b)], i: 0, passes: [], shower: null, waiting: true, asking: id(b), nobody: false, n: 1 }; pushAll(room); await wait(40);
  ok(c.s.adm.controls.find(x => x.a === 'auto').label === 'Pick a card for BOB', 'an answer can be picked for someone');
  await act('auto'); ok(g.history.length === 1 && g.history[0].card, 'a card is shown');
  ok(!('card' in c.s.game.history[0]) && !('card' in tv.s.game.history[0]) && !c.s.game.trail && !c.s.game.cracked, 'nobody else learns which');
  ok(!('controls' in b.s.adm), 'players don’t see the panel');

  // rename, kick, block, let back in
  await c.send({ t: 'a_rename', id: id(a), name: 'annie' }); ok(a.s.me.name === 'ANNIE', 'rename');
  await c.send({ t: 'a_rename', id: id(a), name: 'bob' }); ok(a.s.me.name === 'ANNIE' && c.last('adminSay'), 'not to a name in use');
  const key = a.last('joined').token;
  await c.send({ t: 'a_kick', id: id(a), block: true }); ok(a.last('left').kicked && c.s.adm.blocked.length === 1 && !c.s.adm.players.some(p => p.name === 'ANNIE') && g.players[id(a)].left && g.revealed.length === g.hands[id(a)].length, 'kick and block: their cards go face up');
  const again = await client(port, { t: 'rejoin', code, token: key }); ok(!again.s, 'the old phone can’t walk back in');
  await again.send({ t: 'join', code, name: 'Annie' }); ok(!again.s, 'or join by name');
  await c.send({ t: 'a_unblock', name: 'annie' }); ok(c.s.adm.blocked.length === 0, 'the block can be lifted');

  // stop here
  await b.send({ t: 'pause', on: true }); await act('finish'); ok(c.s.phase === 'gameOver' && !c.s.paused && c.s.game.solution, 'open the case file, even while paused');
  ok(c.s.game.trail.length === 2 && c.s.game.trail[0].n === 0 && c.s.game.trail[1].by[id(c)] >= 3, 'the recap says how close everyone was');
  ok(c.s.game.history[0].card, 'and which card was shown');
  ok(!todo().includes('pause') && c.s.adm.scores === null, 'nothing to pause at the end');
  await act('end'); ok(c.s.phase === 'lobby', 'back to the lobby');
  const back2 = await client(port, { t: 'join', code, name: 'Annie' }); ok(back2.s && back2.s.players.length === 3, 'and Annie can play the next one');
  await c.send({ t: 'adminOff' }); ok(!c.s.adm.on, 'lock it again');
  console.log(checks + ' admin checks passed');
  process.exit(0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
