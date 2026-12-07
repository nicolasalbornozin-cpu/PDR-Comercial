const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const element = (type, props) => ({ type, props: props ?? {} });
const flatten = style => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
let role = 'admin', preview = false, pilot = false;
let teamName, active = true, employmentStatus = 'active';
const user = () => ({ id: 'qa', name: 'Demo', role, teamName, active, employmentStatus });
let platform = 'web';
let dimensions = { width: 390, height: 844, fontScale: 1 };
let insets = { top: 24, bottom: 34, left: 0, right: 0 };
const colors = { primary: '#0E563A', primaryDark: '#093D2A', gold: '#C6A24C', goldOnDark: '#E0C56F', surface: '#FFFFFF', textMuted: '#5F6D65', border: '#E5E9E5' };
function load(file) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const output = {};
  vm.runInNewContext(code, {
    exports: output,
    process: { env: { EXPO_PUBLIC_PDR_PILOT: pilot === undefined ? undefined : pilot ? '1' : '0' } },
    require(id) {
    if (id === 'react/jsx-runtime') return { jsx: element, jsxs: element };
    if (id === 'react-native') return { Platform: { OS: platform }, Text: 'Text', View: 'View', Pressable: 'Pressable', useWindowDimensions: () => dimensions, StyleSheet: { create: x => x } };
    if (id === 'react-native-safe-area-context') return { useSafeAreaInsets: () => insets };
    if (id === '@expo/vector-icons') return { Ionicons: 'Ionicons' };
    if (id === 'expo-router') return { Tabs: { Screen: 'Tabs.Screen' }, useRouter: () => ({ replace() {} }), useSegments: () => ['(tabs)', 'home'] };
    if (id === '@/hooks/useAuth') return { useAuth: () => ({ user: user(), isPreviewing: preview, stopPreview() {} }) };
    if (id === '@/theme') return { colors, typography: { sans: 'sans-serif' }, spacing: { md: 12, lg: 16, sm: 8 }, radii: {}, shadows: {} };
    if (id === '@/utils/bottomNavigation') return metrics;
    if (id === '@/utils/pilotNavigation') return load('src/utils/pilotNavigation.ts');
    if (id === '@/utils/personName') return { displayPersonName: person => person.name };
    if (id === '@/types') return { roleLabels: { seller: 'Ejecutivo' } };
    throw new Error(id);
  } });
  return output;
}
const metrics = load('src/utils/bottomNavigation.ts');
let layout = load('app/(tabs)/_layout.tsx');
const banner = load('src/components/PreviewModeBanner.tsx');

for (const test of [
  { width: 320, bottom: 0, left: 0, right: 0, fontScale: 1 },
  { width: 390, bottom: 34, left: 0, right: 0, fontScale: 1 },
  { width: 844, bottom: 21, left: 44, right: 44, fontScale: 1.5 },
  { width: 1200, bottom: 0, left: 0, right: 0, fontScale: 2.5 },
]) {
  dimensions = { width: test.width, height: 844, fontScale: test.fontScale };
  insets = { top: 0, bottom: test.bottom, left: test.left, right: test.right };
  const geometry = metrics.bottomNavigationMetrics(dimensions.width, insets, dimensions.fontScale);
  for (role of ['admin', 'seller', 'coordinator', 'sales_manager', 'commercial_manager', 'sales_director', 'audiovisual']) {
    const tree = layout.default();
    const options = tree.props.screenOptions, style = flatten(options.tabBarStyle);
    assert.equal(options.tabBarHideOnKeyboard, true);
    assert.equal(options.tabBarLabelPosition, 'below-icon');
    assert.equal(style.backgroundColor, colors.surface);
    assert.equal(style.borderRadius, 30);
    assert.equal(style.position, undefined, 'Navigator reserves layout space; no content overlay');
    assert.ok(style.width <= test.width - test.left - test.right - 24);
    assert.ok(style.width <= 620);
    assert.ok(style.height >= 80);
    assert.ok(style.marginBottom >= insets.bottom && style.marginBottom >= 12);
    const visible = tree.props.children.filter(screen => screen.props.options.href !== null);
    const names = visible.map(screen => screen.props.name).join(',');
    assert.equal(names, role === 'admin' ? 'home,ranking,news,admin,profile' : role === 'audiovisual' ? 'news,profile' : 'home,ranking,news,profile');
    const activeLabel = options.tabBarLabel({ children: 'Inicio', focused: true });
    assert.equal(activeLabel.props.children, 'Inicio');
    assert.equal(activeLabel.props.numberOfLines, 1);
    assert.equal(activeLabel.props.adjustsFontSizeToFit, true);
    assert.equal(flatten(activeLabel.props.style).color, colors.primary);
    assert.equal(options.tabBarLabel({ children: 'Administrar', focused: false }).props.children, test.width < 360 ? 'Admin' : 'Administrar');
    assert.equal(tree.props.children.find(screen => screen.props.name === 'admin').props.options.tabBarAccessibilityLabel, 'Administrar');
    const home = tree.props.children.find(screen => screen.props.name === 'home');
    const activeIcon = home.props.options.tabBarIcon({ focused: true });
    const activeView = activeIcon.type(activeIcon.props);
    assert.equal(flatten(activeView.props.style).backgroundColor, colors.gold);
    assert.equal(activeView.props.importantForAccessibility, 'no-hide-descendants');
    assert.equal(activeView.props.children.props.color, colors.primaryDark);
    const inactiveIcon = home.props.options.tabBarIcon({ focused: false });
    assert.equal(flatten(inactiveIcon.type(inactiveIcon.props).props.style).backgroundColor, undefined);
    preview = true;
    const previewTree = banner.PreviewModeBanner();
    assert.equal(flatten(previewTree.props.style).bottom, geometry.previewOffset);
    assert.ok(flatten(previewTree.props.style).bottom > style.height + style.marginBottom + style.marginTop);
    preview = false;
    assert.equal(banner.PreviewModeBanner(), null);
  }
}
pilot = true;
layout = load('app/(tabs)/_layout.tsx');
const navigation = load('src/utils/pilotNavigation.ts');
for (role of ['admin', 'seller', 'coordinator', 'sales_manager', 'commercial_manager', 'sales_director', 'audiovisual']) {
  const tree = layout.default();
  const visible = tree.props.children.filter(screen => screen.props.options.href !== null);
  const locked = visible.filter(screen => screen.props.options.tabBarButton);
  const expectedLocked = role === 'seller' || role === 'coordinator';
  assert.equal(locked.length, Number(expectedLocked));
  if (expectedLocked) {
    assert.equal(locked[0].props.name, 'home');
    const button = locked[0].props.options.tabBarButton({ children: 'Inicio' });
    assert.equal(button.props.disabled, true);
    assert.equal(button.props.accessibilityState.disabled, true);
  }
  const unlocked = visible.filter(screen => !screen.props.options.tabBarButton).map(screen => screen.props.name).join(',');
  assert.equal(unlocked, role === 'admin' ? 'home,ranking,news,admin,profile' : role === 'audiovisual' ? 'news,profile' : expectedLocked ? 'ranking,news,profile' : 'home,ranking,news,profile');
  const firstTab = role === 'audiovisual' ? 'news' : expectedLocked ? 'ranking' : 'home';
  assert.equal(tree.props.initialRouteName, firstTab);
  assert.equal(navigation.landingTab(user()), '/(tabs)/' + firstTab);
}
for (const fenixRole of ['seller', 'coordinator']) {
  role = fenixRole;
  for (teamName of ['FENIX', ' Fénix ']) {
    const tree = layout.default();
    assert.equal(tree.props.initialRouteName, 'home');
    assert.equal(navigation.landingTab(user()), '/(tabs)/home');
    const home = tree.props.children.find(screen => screen.props.name === 'home');
    assert.equal(home.props.options.tabBarButton, undefined);
    assert.equal(tree.props.children.find(screen => screen.props.name === 'admin').props.options.href, null);
  }
}
teamName = 'FENIX';
role = 'sales_manager';
assert.equal(navigation.hasPilotRestrictions(user()), false);
employmentStatus = 'medical_leave';
assert.equal(navigation.hasPilotRestrictions(user()), true);
role = 'seller';
assert.equal(navigation.hasPilotRestrictions(user()), true);
employmentStatus = 'active';
active = false;
assert.equal(navigation.hasPilotRestrictions(user()), true);
active = true;
teamName = 'FENIX SUR';
assert.equal(navigation.hasPilotRestrictions(user()), true);
teamName = undefined;
for (const galacticosRole of ['seller', 'coordinator']) {
  const member = { ...user(), role: galacticosRole, teamId: '261211793' };
  assert.equal(navigation.landingTab(member), '/(tabs)/home');
  assert.equal(navigation.hasPilotRestrictions({...member, active:false}), true);
  assert.equal(navigation.hasPilotRestrictions({...member, employmentStatus:'medical_leave'}), true);
  assert.equal(navigation.hasPilotRestrictions({...member, teamId:'other',teamName:'GALACTICOS'}), true);
}
console.log('PASS: rounded brand navigation, active gold icon, seven-role visibility, keyboard hiding, safe-area/font-scale layouts and non-overlapping administrator preview banner.');
for (role of ['seller','coordinator','sales_manager']) {
  preview = true;
  const tree = layout.default();
  assert.equal(tree.props.initialRouteName, 'home');
  assert.equal(navigation.landingTab(user(), preview), '/(tabs)/home');
  assert.equal(navigation.hasPilotRestrictions(user(), preview), false);
  const visible = tree.props.children.filter(screen => screen.props.options.href !== null);
  assert.equal(visible.map(screen => screen.props.name).join(','), 'home,ranking,news,profile');
  assert.equal(visible.some(screen => screen.props.options.tabBarButton), false);
  preview = false;
}
console.log('PASS: locked Inicio in ordinary pilot sessions and full operational views in administrator preview.');
for (platform of ['web', 'android']) {
  for (pilot of [undefined, false]) {
    const navigation = load('src/utils/pilotNavigation.ts');
    assert.equal(navigation.hasPilotRestrictions({ ...user(), role: 'admin' }), false);
    assert.equal(navigation.hasPilotRestrictions({ ...user(), role: 'seller' }), pilot === undefined);
  }
}
console.log('PASS: Android and web use the same pilot default and override.');
