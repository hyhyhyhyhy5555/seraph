import assert from "node:assert/strict";
import { createRequire, Module } from "node:module";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";

const require = createRequire(import.meta.url);
const layoutFile = require.resolve("../../app/_layout.tsx");
const react = require("react");

function launch(t, shouldShowLanding = async () => true) {
  delete require.cache[layoutFile];
  const replace = t.mock.fn();
  const readPreferences = t.mock.fn(shouldShowLanding);
  const router = { replace };
  const View = () => null;
  const Stack = () => null;
  Stack.Screen = () => null;
  let currentPath;
  let launchChecked = false;
  let effect;

  const load = Module._load;
  t.mock.method(Module, "_load", function (name, ...args) {
    if (name === "react") return {
      ...react,
      useState: () => [launchChecked, (checked) => { launchChecked = checked; }],
      useEffect: (callback) => { effect = callback; }
    };
    if (name === "expo-router") return {
      Stack,
      usePathname: () => currentPath,
      useRootNavigationState: () => ({ key: "root" }),
      useRouter: () => router
    };
    if (name === "expo-font") return { useFonts: () => [true] };
    if (name === "react-native") return { View, StatusBar: () => null, StyleSheet: { absoluteFill: {} } };
    if (name === "@/lib/launchPreferences") return { shouldShowLanding: readPreferences };
    if (name === "@/theme/ThemeProvider") return {
      ThemeProvider: ({ children }) => children,
      useTheme: () => ({ colorScheme: "light" }),
      useThemeColors: () => ({ background: "white" })
    };
    if (name.endsWith(".otf")) return 1;
    return load.call(this, name, ...args);
  });

  const Layout = require(layoutFile).default;
  const AppNavigator = Layout().props.children.type;
  return {
    replace,
    readPreferences,
    render(path) {
      currentPath = path;
      const { children } = AppNavigator().props;
      return { effect, covered: react.Children.toArray(children).some((element) => element.type === View) };
    }
  };
}

test("opening a chat link immediately shows chat without reading the landing preference", async (t) => {
  const app = launch(t);
  const { covered, effect } = app.render("/chat");
  effect();
  await setImmediate();
  assert.equal(covered, false);
  assert.equal(app.replace.mock.callCount(), 0);
  assert.equal(app.readPreferences.mock.callCount(), 0);
});

test("the default home launch still checks the introduction setting", async (t) => {
  const app = launch(t);
  const { covered, effect } = app.render("/");
  assert.equal(covered, true);
  effect();
  await setImmediate();
  assert.deepEqual(app.replace.mock.calls[0].arguments, ["/landing"]);
});

test("opening a product link while the launch preference is pending cancels its redirect", async (t) => {
  let resolve;
  const app = launch(t, () => new Promise((complete) => { resolve = complete; }));
  const stopHomeCheck = app.render("/").effect();
  const direct = app.render("/manual");
  stopHomeCheck();
  direct.effect();
  resolve(true);
  await setImmediate();
  assert.equal(direct.covered, false);
  assert.equal(app.replace.mock.callCount(), 0);
});

test("a storage error lets the home screen load without an introduction redirect", async (t) => {
  const app = launch(t, async () => { throw new Error("Storage was unavailable"); });
  app.render("/").effect();
  await setImmediate();
  assert.equal(app.replace.mock.callCount(), 0);
  assert.equal(app.render("/").covered, false);
});
