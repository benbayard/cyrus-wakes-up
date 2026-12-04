import type { PlayerRole } from "@cyrus/shared/game-rules";
import { type ReactNode, useState } from "react";
import cyrusSceneImageUrl from "./gallery-assets/scene-cyrus.jpg";
import parentSceneImageUrl from "./gallery-assets/scene-parent.jpg";
import {
  AbilityButton,
  ActionArc,
  ActionButton,
  AlertCard,
  AvatarDisc,
  allIconNames,
  BigButton,
  BooBooMeter,
  CenterBanner,
  CodeTiles,
  ConfettiBurst,
  ConnectionNotice,
  DividerWithText,
  ErrorToast,
  GoalRow,
  HudRegion,
  Icon,
  JoystickRing,
  LogoLockup,
  MenuBackdrop,
  MenuCard,
  NapClock,
  PlayerCard,
  QuietButton,
  ResultHeader,
  RoleIntroLayout,
  RoundIconButton,
  SearchingDots,
  SegmentedControl,
  StatBlock,
  StatusLine,
  TaskTicket,
  TextField,
  TicketColumn,
  Toast,
} from "./index.ts";
import "./ui-gallery.css";

/*
 * Dev-only (`?uiGallery`): every screen of the design rebuilt from the real UI components, then
 * every component in every state, then the icon set. Static sample values throughout, so it
 * needs no server. Use it to review the look on a phone and to check changes to the system.
 */

const noop = () => {};

/** One landscape phone screen (852×393, iPhone 15 sideways) with the 3D room behind it. */
function PhoneFrame({
  title,
  backdropImageUrl,
  children,
}: {
  readonly title: string;
  readonly backdropImageUrl?: string;
  readonly children: ReactNode;
}) {
  return (
    <figure className="ui-gallery-frame-figure">
      <div
        className="ui-gallery-phone-frame"
        style={backdropImageUrl ? { backgroundImage: `url(${backdropImageUrl})` } : undefined}
      >
        {children}
      </div>
      <figcaption>{title}</figcaption>
    </figure>
  );
}

function ParentTopBar({
  sanityPercent,
  moodLabel,
  timeText,
  dayProgress,
  booBooCount,
}: {
  readonly sanityPercent: number;
  readonly moodLabel: string;
  readonly timeText: string;
  readonly dayProgress: number;
  readonly booBooCount: number;
}) {
  return (
    <TopBar
      playerRole="parent"
      opponentName="Mum"
      sanityPercent={sanityPercent}
      moodLabel={moodLabel}
      timeText={timeText}
      dayProgress={dayProgress}
      booBooCount={booBooCount}
    />
  );
}

function TopBar({
  playerRole: role,
  opponentName,
  sanityPercent,
  moodLabel,
  timeText,
  timeCaption = "until nap",
  dayProgress,
  booBooCount,
}: {
  readonly playerRole: PlayerRole;
  readonly opponentName: string;
  readonly sanityPercent: number;
  readonly moodLabel: string;
  readonly timeText: string;
  readonly timeCaption?: string;
  readonly dayProgress: number;
  readonly booBooCount: number;
}) {
  return (
    <>
      <HudRegion region="topLeft">
        <PlayerCard playerRole={role} opponentName={opponentName} sanityPercent={sanityPercent} moodLabel={moodLabel} />
      </HudRegion>
      <HudRegion region="topCenter">
        <NapClock timeText={timeText} caption={timeCaption} dayProgressFraction={dayProgress} />
      </HudRegion>
      <HudRegion region="topRight">
        <BooBooMeter booBooCount={booBooCount} booBoosThatEndTheRound={3} perspective={role} />
        <RoundIconButton icon="menu" accessibleLabel="Menu" onClick={noop} />
      </HudRegion>
    </>
  );
}

function ParentArc({ action, slots }: { readonly action: ReactNode; readonly slots: readonly ReactNode[] }) {
  return (
    <HudRegion region="bottomRight">
      <ActionArc
        actionButton={action}
        abilityButtons={slots.map((slot, slotIndex) => ({
          buttonKey: ["pick-up", "slot-1", "slot-2", "slot-3"][slotIndex] ?? "extra",
          button: slot,
        }))}
      />
    </HudRegion>
  );
}

function Stick({ isActive = false }: { readonly isActive?: boolean }) {
  return (
    <HudRegion region="bottomLeft">
      <JoystickRing isActive={isActive} knobOffsetInPixels={isActive ? { x: 18, y: -10 } : { x: 0, y: 0 }} />
    </HudRegion>
  );
}

function GalleryScreens() {
  const [galleryNickname, setGalleryNickname] = useState("Grandma");
  const [galleryRole, setGalleryRole] = useState<"parent" | "cyrus" | "either">("either");
  return (
    <div className="ui-gallery-grid">
      <PhoneFrame title="Home">
        <MenuBackdrop>
          <div className="ui-gallery-home">
            <div className="ui-gallery-home-intro">
              <LogoLockup />
              <p>One phone is the parent, one is baby Cyrus. Two hours until nap time. Only one of you wants that nap.</p>
            </div>
            <MenuCard width={360}>
              <div className="ui-gallery-stack">
                <TextField
                  fieldId="gallery-name"
                  label="Your name"
                  value={galleryNickname}
                  onChange={setGalleryNickname}
                  maxLength={20}
                />
                <SegmentedControl
                  label="Play as"
                  options={[
                    { value: "parent", label: "Parent", tone: "parent" },
                    { value: "cyrus", label: "Cyrus", tone: "cyrus" },
                    { value: "either", label: "Either", tone: "gold" },
                  ]}
                  selectedValue={galleryRole}
                  onChange={setGalleryRole}
                />
                <BigButton label="Find a game" icon="arrow-right" />
                <DividerWithText text="or play with someone here" />
                <div className="ui-gallery-row">
                  <QuietButton label="Host a party" icon="users" isFullWidth />
                  <QuietButton label="Join a party" icon="keypad" isFullWidth />
                </div>
              </div>
            </MenuCard>
          </div>
        </MenuBackdrop>
      </PhoneFrame>

      <PhoneFrame title="Finding a game">
        <MenuBackdrop dimness="dark">
          <MenuCard width={400}>
            <div className="ui-gallery-stack ui-gallery-centered">
              <div className="ui-gallery-row ui-gallery-row-centered">
                <AvatarDisc playerRole="parent" />
                <SearchingDots />
                <AvatarDisc playerRole={null} isSearching />
              </div>
              <div className="ui-gallery-heading">Finding someone to play with</div>
              <span className="ui-gallery-muted">
                You'll be the <strong className="ui-gallery-parent-text">Parent</strong> · 2 people looking
              </span>
              <QuietButton label="Cancel" />
            </div>
          </MenuCard>
        </MenuBackdrop>
      </PhoneFrame>

      <PhoneFrame title="Party code">
        <MenuBackdrop dimness="dark">
          <MenuCard width={420}>
            <div className="ui-gallery-stack ui-gallery-centered">
              <span className="ui-field-label">Your party code</span>
              <CodeTiles code="BEAR" />
              <span className="ui-gallery-muted">
                On the other phone, tap <strong>Join with code</strong> and type these letters.
              </span>
              <StatusLine tone="good" text="Waiting for player 2" />
              <QuietButton label="Cancel" />
            </div>
          </MenuCard>
        </MenuBackdrop>
      </PhoneFrame>

      <PhoneFrame title="Role intro · Parent">
        <RoleIntroLayout
          playerRole="parent"
          heading="You’re the Parent"
          opponentLine="vs Cyrus (Mum)"
          footnote="Round starts with a 30-second tidy-up while Cyrus naps."
          goals={
            <>
              <GoalRow icon="bandage" tone="danger" title="Keep Cyrus safe" detail="Three boo-boos and you lose." />
              <GoalRow icon="heart" tone="good" title="Keep your cool" detail="Crying and stinky diapers drain your sanity." />
              <GoalRow
                icon="sparkle"
                tone="gold"
                title="Do the chores"
                detail="Finish on time to earn baby-proofing power-ups."
              />
            </>
          }
          readyButton={<BigButton label="I’m ready" tone="parent" isFullWidth={false} />}
          readyCaption={
            <>
              Starts in <strong>5</strong> or when you’re both ready
            </>
          }
        />
      </PhoneFrame>

      <PhoneFrame title="Role intro · Cyrus">
        <RoleIntroLayout
          playerRole="cyrus"
          heading="You’re Cyrus"
          opponentLine="vs the Parent (Grandma)"
          footnote="Round starts with a 30-second tidy-up while you nap."
          goals={
            <>
              <GoalRow
                icon="bandage"
                tone="danger"
                title="Get three boo-boos"
                detail="Climb things, eat things, pull things over."
              />
              <GoalRow
                icon="tear"
                tone="parent"
                title="Wear them down"
                detail="Cry and fill your diaper to drain their sanity."
              />
              <GoalRow icon="moon" tone="gold" title="Beat the nap" detail="If you’re safe at nap time, the parent wins." />
            </>
          }
          readyButton={<BigButton label="I’m ready" tone="cyrus" isFullWidth={false} />}
          readyCaption={
            <>
              Starts in <strong>5</strong> or when you’re both ready
            </>
          }
        />
      </PhoneFrame>

      <PhoneFrame title="Parent · tidy-up rush" backdropImageUrl={parentSceneImageUrl}>
        <TopBar
          playerRole="parent"
          opponentName="Mum"
          sanityPercent={72}
          moodLabel="Coping"
          timeText="Nap"
          timeCaption="in 2 hours"
          dayProgress={0}
          booBooCount={0}
        />
        <HudRegion region="center">
          <CenterBanner headline="Cyrus is napping" chipIcon="broom" chipText="Tidy up before he wakes" chipTimerText="0:24" />
        </HudRegion>
        <ParentArc
          action={<ActionButton playerRole="parent" icon="broom" label="Put away" state="ready" keyboardKey="E" />}
          slots={[
            <AbilityButton key="pick-up" icon="hands" label="Pick up" state="disabled" keyboardKey="␣" />,
            <AbilityButton key="slot-1" icon="lock" label={null} state="empty" keyboardKey="1" />,
            <AbilityButton key="slot-2" icon="lock" label={null} state="empty" keyboardKey="2" />,
            <AbilityButton key="slot-3" icon="lock" label={null} state="empty" keyboardKey="3" />,
          ]}
        />
        <Stick />
      </PhoneFrame>

      <PhoneFrame title="Parent · busy moment" backdropImageUrl={parentSceneImageUrl}>
        <ParentTopBar sanityPercent={41} moodLabel="Frazzled" timeText="1:53" dayProgress={0.21} booBooCount={1} />
        <HudRegion region="leftColumn">
          <AlertCard icon="tear" title="Crying" detail="Stand next to him and hold" tone="urgent" />
          <AlertCard
            icon="stink"
            title="Stinky diaper"
            detail="Carry him to the changing table"
            tone="warning"
            meterFraction={0.45}
          />
        </HudRegion>
        <HudRegion region="rightColumn">
          <TicketColumn
            tickets={[
              {
                ticketKey: 1,
                ticket: (
                  <TaskTicket
                    icon="bottle"
                    taskName="Make a bottle"
                    nextStationName="Sink"
                    stepProgressText="1/2"
                    timeFractionRemaining={0.72}
                    rewardIcon="pacifier"
                    rewardName="a pacifier"
                    isRunningOut={false}
                    sanityGainText="+10"
                    sanityLossText={"\u221210"}
                  />
                ),
              },
              {
                ticketKey: 2,
                ticket: (
                  <TaskTicket
                    icon="carrot"
                    taskName="Chop vegetables"
                    nextStationName="Fridge"
                    stepProgressText="0/3"
                    timeFractionRemaining={0.24}
                    rewardIcon="lock"
                    rewardName="a cabinet lock"
                    isRunningOut
                    sanityGainText="+10"
                    sanityLossText={"\u221210"}
                  />
                ),
              },
              {
                ticketKey: 3,
                ticket: (
                  <TaskTicket
                    icon="trash"
                    taskName="Take out trash"
                    nextStationName="Trash can"
                    stepProgressText="0/2"
                    timeFractionRemaining={0.9}
                    rewardIcon="duck"
                    rewardName="a squeaky toy"
                    isRunningOut={false}
                    sanityGainText="+10"
                    sanityLossText={"\u221210"}
                  />
                ),
              },
            ]}
          />
        </HudRegion>
        <HudRegion region="bottomCenter">
          <Toast icon="trash" text="New chore: take out the trash" />
        </HudRegion>
        <ParentArc
          action={<ActionButton playerRole="parent" icon="heart" label="Soothe" state="ready" keyboardKey="E" />}
          slots={[
            <AbilityButton key="pick-up" icon="hands" label="Pick up" state="ready" keyboardKey="␣" />,
            <AbilityButton key="slot-1" icon="lock" label="Need cabinet" state="disabled" quantity={2} keyboardKey="1" />,
            <AbilityButton key="slot-2" icon="coffee" label="Coffee" state="ready" quantity={1} keyboardKey="2" />,
            <AbilityButton key="slot-3" icon="lock" label={null} state="empty" keyboardKey="3" />,
          ]}
        />
        <Stick isActive />
      </PhoneFrame>

      <PhoneFrame title="Parent · emergency" backdropImageUrl={parentSceneImageUrl}>
        <ParentTopBar sanityPercent={58} moodLabel="Coping" timeText="0:41" dayProgress={0.66} booBooCount={2} />
        <HudRegion region="leftColumn">
          <AlertCard icon="alert" title="Uh-oh! Crayon" detail="Fish it out of his mouth" tone="urgent" countdownText="2.4s" />
          <AlertCard
            icon="climb"
            title="Climbing the couch"
            detail="Grab him before he falls"
            tone="warning"
            meterFraction={0.7}
          />
        </HudRegion>
        <HudRegion region="rightColumn">
          <TicketColumn
            tickets={[
              {
                ticketKey: 1,
                ticket: (
                  <TaskTicket
                    icon="plate"
                    taskName="Load dishwasher"
                    nextStationName="Sink"
                    stepProgressText="0/2"
                    timeFractionRemaining={0.35}
                    rewardIcon="chair"
                    rewardName="a high chair"
                    isRunningOut={false}
                    sanityGainText="+10"
                    sanityLossText={"\u221210"}
                  />
                ),
              },
            ]}
          />
        </HudRegion>
        <ParentArc
          action={<ActionButton playerRole="parent" icon="hands" label="Fish it out!" state="emergency" keyboardKey="E" />}
          slots={[
            <AbilityButton
              key="pick-up"
              icon="hands"
              label="Pick up"
              state="cooldown"
              cooldownFractionRemaining={0.6}
              cooldownSecondsText="9"
              keyboardKey="␣"
            />,
            <AbilityButton
              key="slot-1"
              icon="pacifier"
              label="Pacifier"
              state="highlight"
              highlightRole="parent"
              quantity={1}
              keyboardKey="1"
            />,
            <AbilityButton key="slot-2" icon="lock" label={null} state="empty" keyboardKey="2" />,
            <AbilityButton key="slot-3" icon="lock" label={null} state="empty" keyboardKey="3" />,
          ]}
        />
        <Stick isActive />
      </PhoneFrame>

      <PhoneFrame title="Cyrus · causing trouble" backdropImageUrl={cyrusSceneImageUrl}>
        <TopBar
          playerRole="cyrus"
          opponentName="Grandma"
          sanityPercent={41}
          moodLabel="Frazzled"
          timeText="1:53"
          dayProgress={0.21}
          booBooCount={1}
        />
        <HudRegion region="leftColumn">
          <AlertCard icon="tear" title="WAAAH!" detail="Draining their sanity" tone="cyrus" />
        </HudRegion>
        <HudRegion region="rightColumn">
          <TicketColumn
            heading="Parent’s chores"
            tickets={[
              {
                ticketKey: 1,
                ticket: (
                  <TaskTicket
                    icon="bottle"
                    taskName="Make a bottle"
                    nextStationName="Sink"
                    stepProgressText="1/2"
                    timeFractionRemaining={0.6}
                    rewardIcon="pacifier"
                    rewardName="a pacifier"
                    isRunningOut={false}
                    sanityGainText="+10"
                    sanityLossText={"\u221210"}
                  />
                ),
              },
              {
                ticketKey: 2,
                ticket: (
                  <TaskTicket
                    icon="carrot"
                    taskName="Chop vegetables"
                    nextStationName="Fridge"
                    stepProgressText="0/3"
                    timeFractionRemaining={0.3}
                    rewardIcon="lock"
                    rewardName="a cabinet lock"
                    isRunningOut={false}
                    sanityGainText="+10"
                    sanityLossText={"\u221210"}
                  />
                ),
              },
            ]}
          />
        </HudRegion>
        <HudRegion region="bottomCenter">
          <Toast icon="bandage" text="Boo-boo! The vase fell over" tone="urgent" />
        </HudRegion>
        <HudRegion region="bottomRight">
          <ActionArc
            actionButton={<ActionButton playerRole="cyrus" icon="crayon" label="Eat crayon" state="ready" keyboardKey="E" />}
            abilityButtons={[
              {
                buttonKey: "cry",
                button: (
                  <AbilityButton
                    icon="tear"
                    label="Cry"
                    state="cooldown"
                    cooldownFractionRemaining={0.5}
                    cooldownSecondsText="12"
                    keyboardKey="␣"
                  />
                ),
              },
              { buttonKey: "diaper", button: <AbilityButton icon="stink" label="Diaper" state="ready" keyboardKey="1" /> },
              {
                buttonKey: "gremlin",
                button: <AbilityButton icon="bolt" label="Gremlin" state="highlight" highlightRole="cyrus" keyboardKey="2" />,
              },
              { buttonKey: "wriggle", button: <AbilityButton icon="wriggle" label="Wriggle" state="disabled" keyboardKey="3" /> },
            ]}
          />
        </HudRegion>
        <Stick isActive />
      </PhoneFrame>

      <PhoneFrame title="Result · parent wins" backdropImageUrl={parentSceneImageUrl}>
        <div className="ui-gallery-dimmed-overlay">
          <ConfettiBurst />
          <MenuCard width={400}>
            <ResultHeader playerRole="parent" hasWon title="You win!" reason="Cyrus fell asleep safe and sound." />
            <div className="ui-gallery-stack">
              <div className="ui-gallery-row">
                <StatBlock value="2/3" caption="Boo-boos" />
                <StatBlock value="4" caption="Chores done" />
                <StatBlock value="38%" caption="Sanity left" />
              </div>
              <div className="ui-gallery-row">
                <BigButton label="Rematch" icon="swap" tone="cyrus" />
                <QuietButton label="Lobby" />
              </div>
              <div className="ui-gallery-row ui-gallery-muted">
                <Icon name="swap" size={15} />
                Rematch swaps roles: you’ll play Cyrus next.
              </div>
            </div>
          </MenuCard>
        </div>
      </PhoneFrame>

      <PhoneFrame title="Reconnecting + error" backdropImageUrl={parentSceneImageUrl}>
        <div className="ui-gallery-dimmed-overlay">
          <MenuCard width={440}>
            <ConnectionNotice
              title="Mum’s phone lost connection"
              detail={
                <>
                  The game is paused. If they’re not back in <strong>24s</strong>, you win.
                </>
              }
              countdownFraction={0.8}
            />
          </MenuCard>
        </div>
        <HudRegion region="bottomCenter">
          <ErrorToast text="Couldn’t reach the game server. Retrying…" />
        </HudRegion>
      </PhoneFrame>
    </div>
  );
}

function GallerySection({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="ui-gallery-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Labelled({ caption, children }: { readonly caption: string; readonly children: ReactNode }) {
  return (
    <div className="ui-gallery-labelled">
      {children}
      <span>{caption}</span>
    </div>
  );
}

function GalleryComponents() {
  return (
    <>
      <GallerySection title="Ability button · 62px · every state">
        <div className="ui-gallery-row ui-gallery-row-spaced">
          <Labelled caption="Ready (with count + key)">
            <AbilityButton icon="coffee" label="Coffee" state="ready" quantity={2} keyboardKey="2" />
          </Labelled>
          <Labelled caption="Highlight · parent">
            <AbilityButton icon="pacifier" label="Pacifier" state="highlight" highlightRole="parent" />
          </Labelled>
          <Labelled caption="Highlight · Cyrus">
            <AbilityButton icon="bolt" label="Gremlin" state="highlight" highlightRole="cyrus" />
          </Labelled>
          <Labelled caption="Cooldown 75%">
            <AbilityButton icon="tear" label="Cry" state="cooldown" cooldownFractionRemaining={0.75} cooldownSecondsText="18" />
          </Labelled>
          <Labelled caption="Cooldown 20%">
            <AbilityButton icon="stink" label="Diaper" state="cooldown" cooldownFractionRemaining={0.2} cooldownSecondsText="4" />
          </Labelled>
          <Labelled caption="Can’t use yet">
            <AbilityButton icon="lock" label="Need cabinet" state="disabled" quantity={2} />
          </Labelled>
          <Labelled caption="Empty slot">
            <AbilityButton icon="lock" label={null} state="empty" />
          </Labelled>
        </div>
      </GallerySection>

      <GallerySection title="Action button · 108px">
        <div className="ui-gallery-row ui-gallery-row-spaced">
          <Labelled caption="Parent">
            <ActionButton playerRole="parent" icon="heart" label="Hold to soothe" state="ready" />
          </Labelled>
          <Labelled caption="Cyrus">
            <ActionButton playerRole="cyrus" icon="climb" label="Climb" state="ready" />
          </Labelled>
          <Labelled caption="Emergency">
            <ActionButton playerRole="parent" icon="hands" label="Fish it out!" state="emergency" />
          </Labelled>
          <Labelled caption="Nothing in reach">
            <ActionButton playerRole="parent" icon="hands" label="Nothing in reach" state="idle" />
          </Labelled>
        </div>
      </GallerySection>

      <GallerySection title="Top bar pieces">
        <div className="ui-gallery-row ui-gallery-row-spaced ui-gallery-row-top">
          <div className="ui-gallery-stack">
            <PlayerCard playerRole="parent" opponentName="Mum" sanityPercent={82} moodLabel="Calm" />
            <PlayerCard playerRole="parent" opponentName="Mum" sanityPercent={41} moodLabel="Frazzled" />
            <PlayerCard playerRole="cyrus" opponentName="Grandma" sanityPercent={18} moodLabel="Running on fumes" />
          </div>
          <div className="ui-gallery-stack">
            <NapClock timeText="1:53" caption="until nap" dayProgressFraction={0.21} />
            <NapClock timeText="0:08" caption="until nap" dayProgressFraction={0.97} />
            <div className="ui-gallery-row">
              <BooBooMeter booBooCount={0} booBoosThatEndTheRound={3} perspective="parent" />
              <BooBooMeter booBooCount={2} booBoosThatEndTheRound={3} perspective="cyrus" />
            </div>
            <div className="ui-gallery-row">
              <RoundIconButton icon="menu" accessibleLabel="Menu" onClick={noop} />
              <RoundIconButton icon="volume" accessibleLabel="Sound on" onClick={noop} />
            </div>
          </div>
        </div>
      </GallerySection>

      <GallerySection title="Alerts · 236px">
        <div className="ui-gallery-row ui-gallery-row-spaced ui-gallery-row-top">
          <AlertCard icon="alert" title="Uh-oh! Crayon" detail="Fish it out of his mouth" tone="urgent" countdownText="2.4s" />
          <AlertCard
            icon="stink"
            title="Stinky diaper"
            detail="Carry him to the changing table"
            tone="warning"
            meterFraction={0.45}
          />
          <AlertCard icon="timer" title="Arms getting tired" detail="Put him down soon" tone="info" meterFraction={0.3} />
          <AlertCard
            icon="chair"
            title="High chair"
            detail="Throw peas to get out"
            tone="cyrus"
            meterFraction={0.4}
            countdownText="8s"
          />
        </div>
      </GallerySection>

      <GallerySection title="Chore tickets · 204px">
        <div className="ui-gallery-row ui-gallery-row-spaced ui-gallery-row-top">
          <TaskTicket
            icon="phone"
            taskName="Answer a work call"
            nextStationName="Desk"
            stepProgressText="0/1"
            timeFractionRemaining={0.8}
            rewardIcon="coffee"
            rewardName="coffee"
            isRunningOut={false}
            sanityGainText="+10"
            sanityLossText={"\u221210"}
          />
          <TaskTicket
            icon="carrot"
            taskName="Chop vegetables"
            nextStationName="Cutting board"
            stepProgressText="1/3"
            timeFractionRemaining={0.2}
            rewardIcon="lock"
            rewardName="a cabinet lock"
            isRunningOut
            sanityGainText="+10"
            sanityLossText={"\u221210"}
          />
        </div>
      </GallerySection>

      <GallerySection title="Toasts, banners, stick">
        <div className="ui-gallery-row ui-gallery-row-spaced">
          <Toast icon="trash" text="New chore: take out the trash" />
          <Toast icon="bandage" text="Boo-boo! The vase fell over" tone="urgent" />
          <ErrorToast text="Couldn’t reach the game server. Retrying…" />
        </div>
        <div className="ui-gallery-row ui-gallery-row-spaced ui-gallery-banner-swatch">
          <CenterBanner headline="Cyrus woke up!" chipIcon="sparkle" chipText="2 hours until nap" />
          <JoystickRing isActive={false} knobOffsetInPixels={{ x: 0, y: 0 }} />
          <JoystickRing isActive knobOffsetInPixels={{ x: 20, y: -14 }} />
        </div>
      </GallerySection>

      <GallerySection title="Icons · 24px grid, 2px round stroke">
        <div className="ui-gallery-icons">
          {allIconNames.map((iconName) => (
            <Labelled key={iconName} caption={iconName}>
              <Icon name={iconName} size={28} />
            </Labelled>
          ))}
        </div>
      </GallerySection>
    </>
  );
}

export function UiGallery() {
  return (
    <div className="ui-gallery">
      <header className="ui-gallery-header">
        <h1>Cyrus Wakes Up · UI system</h1>
        <p>Every screen from the design, built from the real components, then each component in every state.</p>
      </header>
      <GalleryScreens />
      <GalleryComponents />
    </div>
  );
}
