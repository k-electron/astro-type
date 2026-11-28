import type { ComponentType } from 'react';
import { AcademyHome } from './AcademyHome';
import { PauseMenu } from './PauseMenu';
import { HeaderNav } from './HeaderNav';
import { useHeaderHeight } from './useHeaderHeight';
import { HUD } from './HUD';
import { TextPromptStream } from './TextPromptStream';
import { GalaxyMap } from './GalaxyMap';
import { Hangar } from './Hangar';
import { Analytics } from './Analytics';
import { PixiActionDeck } from '../deck/PixiActionDeck';
import { FreeFlight } from './FreeFlight';
import { Debrief } from './Debrief';
import { GlobalCosmicBackground } from './GlobalCosmicBackground';
import { useGameState } from '../app/useGameState';
import type { Screen } from '../game/machine';
import {
  isNavigatorPrototype,
  NavigatorPrototype,
} from './navigatorPrototype/NavigatorPrototype';

/**
 * The starfield behind everything. It selects the two fields that speed it up
 * itself, so a change to either re-renders only the starfield, not the app.
 */
function CosmicBackdrop() {
  const { onFlightDeck, overdriveActive, multiplier, backdrop } = useGameState(
    (state) => ({
      onFlightDeck: state.screen === 'flight-deck',
      overdriveActive: state.run.overdriveActive,
      multiplier: state.run.multiplier,
      backdrop: state.profile.cosmetics.backdrop.equipped,
    }),
  );
  return (
    <GlobalCosmicBackground
      overdriveActive={onFlightDeck && overdriveActive}
      multiplier={onFlightDeck ? multiplier : 1}
      backdrop={backdrop}
    />
  );
}

/**
 * The screens that cover the page, by name, each an overlay in the shell.
 * Adding a Screen to the type breaks the build here until it has a component.
 */
type OverlayScreen = Exclude<Screen, 'academy-home' | 'flight-deck'>;
const OVERLAYS: Record<OverlayScreen, ComponentType> = {
  'pause-menu': PauseMenu,
  'galaxy-map': GalaxyMap,
  hangar: Hangar,
  analytics: Analytics,
  'free-flight': FreeFlight,
  debrief: Debrief,
};

function overlayFor(screen: Screen): ComponentType | undefined {
  return screen in OVERLAYS ? OVERLAYS[screen as OverlayScreen] : undefined;
}

export default function App() {
  const headerRef = useHeaderHeight();

  // App selects only what it shows itself. The Run's moving fields (Drones,
  // score, Streak, the typed index) belong to the deck, the HUD and the text
  // prompt, which select them on their own.
  const screen = useGameState((state) => state.screen);
  // The screen on top, if one covers the page. The Flight Deck behind it can't
  // be reached by key, click or screen reader until it goes.
  const Overlay = overlayFor(screen);

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500/30 selection:text-cyan-200 overflow-x-hidden">
      {/* Global Cosmic Starfield Background: tranquil on home & modals; streaking stars ONLY during active flight */}
      <CosmicBackdrop />

      {/* Strict Top Bar Contract */}
      <HeaderNav ref={headerRef} />

      {/* Main Game Screen */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:px-6 flex flex-col gap-4">
        {isNavigatorPrototype() ? (
          /* PROTOTYPE (#193): the Navigator's variants, dev builds only */
          <NavigatorPrototype />
        ) : screen === 'academy-home' ? (
          /* Title Screen / Academy Briefing */
          <AcademyHome />
        ) : (
          /* Active Flight Deck */
          <div
            className="flex-1 flex flex-col gap-3"
            inert={Overlay !== undefined}
          >
            {/* Top HUD Telemetry */}
            <HUD />

            {/* Text Prompt Stream */}
            <TextPromptStream />

            {/* Action Deck */}
            <PixiActionDeck />
          </div>
        )}
      </main>

      {/* The screen on top, in the shell */}
      {Overlay && !isNavigatorPrototype() && <Overlay />}
    </div>
  );
}
