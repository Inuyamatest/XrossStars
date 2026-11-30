/* DC01（新カード）の自動テスト（node test/dc01.test.js で実行）
 *  - DC01-016 レボリューションアーツ：オーバーキルX → 対戦相手の他のリーダー1体にXの倍のダメージ
 *  - DC01-033 ヘイトリッドレイン：プレイ時に対戦相手は手札を1枚捨てる／アタック強化+20／エコー
 */
const assert = require('assert');
const CardLookup = require('../js/engine/cardLookup.js');
const GameState = require('../js/engine/gameState.js');
const ResolutionStack = require('../js/engine/resolutionStack.js');
const Match = require('../js/engine/match.js');
const CardEffectData = require('../js/engine/cardEffectData.js');
const EffectResolver = require('../js/engine/effectResolver.js');

const cardIndex = CardLookup.loadDefaultCardIndexNode();
let passed = 0; let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok -', name); } catch (e) { failed++; console.log('  FAIL -', name); console.log('       ', e.message); }
}
const LEADERS_A = ['BP01-001', 'BP01-002', 'BP01-003', 'BP01-004'];
const LEADERS_B = ['BP01-005', 'BP01-006', 'BP01-007', 'BP01-008'];
LEADERS_A.concat(LEADERS_B).forEach((id) => { delete CardEffectData.REGISTRY[id]; }); // 覚醒時効果の影響を受けない
const FILLER = 'BP01-046';
function makeState() {
  const s = Match.createMatch({
    matchId: 't', mode: 'STANDARD', firstPlayer: 'playerA', ppTicketCardId: 'ST01-024',
    playerA: { leaderCardIds: LEADERS_A, deckCardIds: new Array(50).fill(FILLER), tacticsDeckCardIds: [] },
    playerB: { leaderCardIds: LEADERS_B, deckCardIds: new Array(50).fill(FILLER), tacticsDeckCardIds: [] },
  });
  s.turn.activePlayer = 'playerA';
  s.players.playerA.hand = [];
  s.players.playerA.ppCards.max = 10; s.players.playerA.ppCards.tapped = 0;
  return s;
}
const inst = (id) => GameState.createCardInstance(id);
function attack(s, cardId, opts) {
  const c = inst(cardId); s.players.playerA.hand.push(c);
  EffectResolver.playAttackCardWithEffects(s, 'playerA', c.instanceId, Object.assign({ attackerLeaderIndex: 0, targetPlayerId: 'playerB', targetLeaderIndex: 0 }, opts || {}), cardIndex);
  ResolutionStack.resolveAll(s.resolutionStack, s);
}
function memoria(s, cardId, opts) {
  const c = inst(cardId); s.players.playerA.hand.push(c);
  EffectResolver.playMemoriaCardWithEffects(s, 'playerA', c.instanceId, opts || {}, cardIndex);
  ResolutionStack.resolveAll(s.resolutionStack, s);
}
const atk = (s) => GameState.getLeaderCurrentAtk(cardIndex, s.players.playerA.leaders[0]);
const maxHp = (l) => GameState.getLeaderMaxHp(cardIndex, l);

console.log('=== 台帳 ===');
test('2枚とも登録され、画像がある', () => {
  const r = cardIndex['DC01-016']; const h = cardIndex['DC01-033'];
  assert.strictEqual(r.name, 'レボリューションアーツ'); assert.strictEqual(r.cardType, 'ATTACK'); assert.strictEqual(r.color, 'yellow'); assert.strictEqual(r.cost, 1); assert.strictEqual(r.ace, true);
  assert.strictEqual(h.name, 'ヘイトリッドレイン'); assert.strictEqual(h.cardType, 'MEMORIA'); assert.strictEqual(h.color, 'green'); assert.strictEqual(h.cost, 1); assert.strictEqual(h.ace, true);
  assert.ok(r.imageUrl && h.imageUrl);
});

console.log('=== DC01-016 レボリューションアーツ ===');
test('余ったダメージ10なら、他のリーダー1体に20', () => {
  const s = makeState(); const B = s.players.playerB.leaders;
  B[0].damage = maxHp(B[0]) - (atk(s) - 10); // 残り体力 = 攻撃力-10
  attack(s, 'DC01-016', { chooseTarget: (c) => c.findIndex((x) => x.leaderIndex === 1) });
  assert.ok(B[0].isDown);
  assert.strictEqual(B[1].damage, 20);
});
test('ちょうど倒した（余り0）なら何もしない', () => {
  const s = makeState(); const B = s.players.playerB.leaders;
  B[0].damage = maxHp(B[0]) - atk(s);
  attack(s, 'DC01-016');
  assert.ok(B[0].isDown);
  assert.deepStrictEqual(B.slice(1).map((l) => l.damage), [0, 0, 0]);
});
test('倒せなければ何もしない', () => {
  const s = makeState(); const B = s.players.playerB.leaders;
  attack(s, 'DC01-016');
  assert.ok(!B[0].isDown);
  assert.deepStrictEqual(B.slice(1).map((l) => l.damage), [0, 0, 0]);
});
test('強化で余りが増えれば、その倍（+50で余り50なら100）', () => {
  const s = makeState(); const B = s.players.playerB.leaders;
  B[0].damage = maxHp(B[0]) - atk(s);
  memoria(s, 'BP05-049'); // 忍び寄る影：次のアタック+50
  attack(s, 'DC01-016', { chooseTarget: (c) => c.findIndex((x) => x.leaderIndex === 2) });
  assert.strictEqual(B[2].isDown || B[2].damage === 100, true, 'damage=' + B[2].damage);
});

console.log('=== DC01-033 ヘイトリッドレイン ===');
test('プレイ時に相手は手札を1枚捨て、次のアタック+20', () => {
  const s = makeState();
  s.players.playerB.hand = [inst(FILLER), inst(FILLER)];
  memoria(s, 'DC01-033');
  assert.strictEqual(s.players.playerB.hand.length, 1);
  assert.strictEqual(s.players.playerA.pendingAttackBoost, 20);
});
test('エコーを持つ', () => {
  assert.ok(CardEffectData.hasKeyword('DC01-033', 'ECHO'));
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
