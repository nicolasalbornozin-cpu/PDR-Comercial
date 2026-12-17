const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const element = (type, props) => ({ type, props: props ?? {} });
const code = ts.transpileModule(fs.readFileSync('app/(tabs)/ranking.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const serviceCode = ts.transpileModule(fs.readFileSync('src/services/snapshotService.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function harness(role) {
  const values = [], effects = [], pendingEffects = [], requests = [];
  let cursor = 0, effectCursor = 0;
  const user = { id: 'ranking-viewer', role };
  const output = {};
  const service = {};
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; }, limit() { return this; },
    async maybeSingle() { return { data: null }; },
  };
  vm.runInNewContext(serviceCode, {
    exports: service,
    require(id) {
      if (id === '@/services/supabase') return { supabase: {
        from: () => query,
        async rpc(name, args) {
          if (name === 'ranking_executive_count') return { data: 1 };
          const previous = args.p_slot === 'previous';
          const data = args.p_mode === 'teams'
            ? [{ value: previous ? 300 : 200, isCurrentUser: true }]
            : [{ value: previous ? 10000 : 6576.92, isCurrentUser: role === 'sales_manager' },
              { value: previous ? 8000 : 7222.42 }, { value: previous ? 9000 : 2730.17 }];
          return { data };
        },
      } };
      return {};
    },
  });
  vm.runInNewContext(code, {
    exports: output,
    require(id) {
      if (id === 'react') return {
        useState(initial) {
          const i = cursor++;
          if (!(i in values)) values[i] = initial;
          return [values[i], next => { values[i] = typeof next === 'function' ? next(values[i]) : next; }];
        },
        useMemo: fn => fn(),
        useEffect(fn, deps) {
          const i = effectCursor++, previous = effects[i];
          if (!previous || deps.some((value, index) => !Object.is(value, previous.deps[index]))) {
            previous?.cleanup?.();
            effects[i] = { deps };
            pendingEffects.push(() => { effects[i].cleanup = fn(); });
          }
        },
      };
      if (id === 'react/jsx-runtime') return { jsx: element, jsxs: element };
      if (id === 'react-native') return { FlatList: 'FlatList', Pressable: 'Pressable', Text: 'Text', View: 'View', StyleSheet: { create: x => x } };
      if (id === '@expo/vector-icons') return { Ionicons: 'Ionicons' };
      if (id === '@/hooks/useAuth') return { useAuth: () => ({ user, isPreviewing: role === 'admin' }) };
      if (id === '@/hooks/useCommercialRefresh') return { useCommercialRefresh: () => 0 };
      if (id === '@/utils/pilotNavigation') return { hasPilotRestrictions: () => false };
      if (id === '@/services/snapshotService') return { snapshotService: {
        async getRanking(account, period, options) {
          requests.push({ userId: account.id, period, ...options });
          const suffix = options.rankingSlot === 'previous' ? '-previous' : '';
          return [{ userId: `${period}-${options.rankingMode}${suffix}`, position: 1, value: 100, emittedValue: 40, notEmittedValue: 60, isCurrentUser: true }];
        },
        async getRankingHeader(account, period, options) {
          const header = await service.snapshotService.getRankingHeader(account, period, options);
          return { ...header, periodLabel: period === 'annual' ? '2026' : options.rankingSlot==='previous' ? 'Noviembre comercial 2026' : 'Diciembre comercial 2026' };
        },
      } };
      if (id === '@/utils/format') return { formatUF: value => String(value) };
      if (id === '@/theme') return { colors: {}, radii: {}, shadows: {}, spacing: {}, typography: {} };
      if (id.startsWith('@/components/')) return new Proxy({}, { get: (_, key) => key });
      throw new Error(id);
    },
  });
  return {
    requests,
    render() {
      cursor = 0; effectCursor = 0;
      const tree = output.default();
      pendingEffects.splice(0).forEach(fn => fn());
      return tree;
    },
    async settle() { await new Promise(resolve => setTimeout(resolve, 0)); return this.render(); },
  };
}
function walk(node, fn) {
  if (node === null || node === undefined || node === false) return;
  if (Array.isArray(node)) return node.forEach(child => walk(child, fn));
  fn(node);
  if (typeof node === 'object') {
    walk(node.props.children, fn);
    walk(node.props.ListHeaderComponent, fn);
  }
}
function text(node) {
  const parts = []; walk(node, item => { if (typeof item === 'string' || typeof item === 'number') parts.push(String(item)); });
  return parts.join('');
}
function all(tree, predicate) {
  const matches = []; walk(tree, node => { if (typeof node === 'object' && predicate(node)) matches.push(node); }); return matches;
}
function one(tree, predicate) { const found = all(tree, predicate); assert.equal(found.length, 1); return found[0]; }
const modeButton = (tree, label) => one(tree, node => node.type === 'Pressable' && text(node) === label);
const periodTabs = tree => one(tree, node => node.type === 'RankingTabs');
const list = tree => one(tree, node => node.type === 'FlatList');

(async () => {
  for (const role of ['seller', 'coordinator', 'sales_manager', 'commercial_manager', 'sales_director', 'admin']) {
    const screen = harness(role);
    let tree = screen.render();
    assert.equal(screen.requests.at(-1).rankingMode, 'executives');
    assert.equal(all(tree, node => node.props.accessibilityRole === 'tablist').length, 1);
    modeButton(tree, 'Por coordinador');
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'annual-executives');
    assert.ok(text(tree).includes('Ranking por ejecutivo'));

    periodTabs(tree).props.onChange('monthly'); tree = screen.render();
    modeButton(tree, 'Por ejecutivo'); modeButton(tree, 'Por equipo');
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-executives');
    const currentTotal = role === 'sales_manager' ? '6576.92' : role === 'coordinator' ? '200' : '16529.51';
    assert.equal(text(tree).includes(currentTotal), true);
    modeButton(tree, 'Anterior').props.onPress(); tree = screen.render();
    assert.equal(list(tree).props.data.length, 0, 'November must not appear under October');
    assert.equal(screen.requests.at(-1).rankingSlot, 'previous');
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-executives-previous');
    assert.ok(text(tree).includes('Noviembre comercial 2026'));
    const previousTotal = role === 'sales_manager' ? '10000' : role === 'coordinator' ? '300' : '27000';
    assert.equal(text(tree).includes(previousTotal), true);
    assert.equal(all(tree, node => node.type === 'Pressable' && text(node) === 'Por unidad').length, 0);
    modeButton(tree, 'Por equipo').props.onPress(); tree = screen.render();
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-teams-previous');
    assert.equal(text(tree).includes(role === 'sales_manager' ? '10000' : '27000'), true);
    modeButton(tree, 'Vigente').props.onPress(); tree = screen.render();
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-teams');
    assert.ok(text(tree).includes('Diciembre comercial 2026'));
    modeButton(tree, 'Por equipo').props.onPress(); tree = screen.render();
    assert.equal(screen.requests.at(-1).rankingMode, 'teams');
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-teams');
    assert.ok(text(tree).includes('Ranking de equipos'));

    periodTabs(tree).props.onChange('annual'); tree = screen.render();
    assert.equal(screen.requests.at(-1).rankingMode, 'executives', role + ': annual keeps its own selection');
    assert.equal(list(tree).props.data.length, 0, 'Never render stale monthly teams in annual');
    assert.equal(all(tree, node => node.props.accessibilityRole === 'tablist').length, 1);
    assert.equal(text(tree).includes('Los totales de equipos'), false);
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'annual-executives');
    modeButton(tree, 'Por coordinador').props.onPress(); tree = screen.render();
    assert.equal(screen.requests.at(-1).rankingMode, 'teams');
    assert.equal(screen.requests.at(-1).rankingSlot, 'current');
    assert.equal(list(tree).props.data.length, 0, 'Never render executive rows in coordinator mode');
    tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'annual-teams');
    assert.ok(text(tree).includes('Ranking por coordinador'));
    one(tree, node => node.type === 'Pressable' && text(node) === 'Ver emitidas vs. sin emitir').props.onPress(); tree = screen.render();
    assert.equal(list(tree).props.extraData, true, 'Annual emission comparison remains available');

    periodTabs(tree).props.onChange('monthly'); tree = screen.render(); tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-teams', 'Monthly team selection is preserved');
    modeButton(tree, 'Por ejecutivo').props.onPress(); tree = screen.render(); tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'monthly-executives');
    periodTabs(tree).props.onChange('annual'); tree = screen.render(); tree = await screen.settle();
    assert.equal(list(tree).props.data[0].userId, 'annual-teams', 'Annual coordinator selection is preserved');
    assert.equal(screen.requests.some(request => request.rankingMode === 'units'), false);
  }
  console.log('PASS: all six commercial roles can switch annual executive/coordinator and monthly executive/team modes independently, with no stale rows and with emission comparison.');
})().catch(error => { console.error(error); process.exitCode = 1; });
