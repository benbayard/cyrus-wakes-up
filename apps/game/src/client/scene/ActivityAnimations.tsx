import { type FloorPosition, getInteractiveObjectDefinition, interactiveObjectDefinitions } from "@cyrus/shared/apartment";
import { type GameState, getNextStepOfTicket, type TaskStepDefinition } from "@cyrus/shared/game-rules";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { useGameClientStore } from "../state/game-client-store.ts";

/**
 * Little animations that show what's going on, visible to both players:
 *  - while the parent holds a task step, the activity plays at that station
 *    (water running at the sink, a knife chopping, a plate sliding into the dishwasher…);
 *  - soothing shows hearts over Cyrus, a diaper change wiggles a diaper on the table;
 *  - high chairs, playpens and the squeaky toy appear around Cyrus while he's stuck;
 *  - baby-proofed cabinets and drawers get a gold padlock.
 *
 * Built from simple shapes for now; they're separate from the furniture models so the
 * two can evolve independently.
 */
export function ActivityAnimations() {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  if (!latestGameState) {
    return null;
  }
  const activity = describeCurrentActivity(latestGameState);
  const containment = latestGameState.cyrusStatus.containment;
  return (
    <group>
      {activity && <StationActivity animation={activity.animation} stationTop={activity.stationTop} />}
      {latestGameState.parentStatus.heldInteraction?.action === "sootheCyrus" && (
        <FloatingHearts position={latestGameState.playerPositions.cyrus} />
      )}
      {containment?.containmentKind === "highChair" && <HighChair position={containment.position} />}
      {containment?.containmentKind === "playpen" && <Playpen position={containment.position} />}
      {containment?.containmentKind === "squeakyToy" && <SqueakyDuck position={containment.position} />}
      <LockedOpenablePadlocks objectStates={latestGameState.objectStates} />
    </group>
  );
}

type ActivityAnimationKind = TaskStepDefinition["activityAnimation"] | "changingDiaper";

/** Which animation to play (if any) and where: the top of the station the parent is holding at. */
function describeCurrentActivity(
  gameState: GameState,
): { readonly animation: ActivityAnimationKind; readonly stationTop: [number, number, number] } | null {
  const heldInteraction = gameState.parentStatus.heldInteraction;
  if (!heldInteraction) {
    return null;
  }
  let stationIdentifier: string | undefined;
  let animation: ActivityAnimationKind | undefined;
  if (heldInteraction.action === "changeDiaper") {
    stationIdentifier = "nurseryChangingTable";
    animation = "changingDiaper";
  } else if (heldInteraction.action === "doTaskStep") {
    const taskTicket = gameState.taskTickets.find((ticket) => String(ticket.ticketNumber) === heldInteraction.targetIdentifier);
    const nextStep = taskTicket ? getNextStepOfTicket(taskTicket) : undefined;
    stationIdentifier = nextStep?.stationIdentifier;
    animation = nextStep?.activityAnimation;
  }
  const station = stationIdentifier ? getInteractiveObjectDefinition(stationIdentifier) : undefined;
  if (!animation || station?.objectKind !== "station") {
    return null;
  }
  // Counters are only 0.9 m tall, but the fridge and front door are much taller: cap at counter height.
  const workSurfaceHeight = Math.min(station.heightInMetres, 0.95);
  return { animation, stationTop: [station.footprint.centre.x, workSurfaceHeight, station.footprint.centre.z + 0.15] };
}

function StationActivity(props: { readonly animation: ActivityAnimationKind; readonly stationTop: [number, number, number] }) {
  const animatedPartRef = useRef<Group>(null);
  const { animation } = props;

  // One loop drives every kind of activity; each moves the animated part differently.
  useFrame(({ clock }) => {
    const animatedPart = animatedPartRef.current;
    if (!animatedPart) {
      return;
    }
    const elapsedSeconds = clock.getElapsedTime();
    animatedPart.position.set(0, 0, 0);
    animatedPart.rotation.set(0, 0, 0);
    animatedPart.scale.set(1, 1, 1);
    switch (animation) {
      case "chopping":
        // A quick up-and-down knife.
        animatedPart.position.y = 0.05 + Math.abs(Math.sin(elapsedSeconds * 14)) * 0.12;
        break;
      case "rinsing":
        // The dish bobs under the tap.
        animatedPart.rotation.z = Math.sin(elapsedSeconds * 6) * 0.35;
        break;
      case "loading":
        // A plate slides back and forth into the dishwasher rack.
        animatedPart.position.z = -((elapsedSeconds * 0.8) % 1) * 0.35;
        break;
      case "stirring":
        animatedPart.rotation.y = elapsedSeconds * 6;
        break;
      case "warming":
        // The flame flickers.
        animatedPart.scale.set(1, 0.8 + Math.abs(Math.sin(elapsedSeconds * 18)) * 0.5, 1);
        break;
      case "tying":
        animatedPart.rotation.y = Math.sin(elapsedSeconds * 9) * 0.6;
        animatedPart.scale.set(1, 1 - Math.abs(Math.sin(elapsedSeconds * 9)) * 0.15, 1);
        break;
      case "talking":
        // A speech bubble bobbing over the laptop.
        animatedPart.position.y = 0.35 + Math.sin(elapsedSeconds * 4) * 0.05;
        break;
      case "changingDiaper":
        animatedPart.rotation.z = Math.sin(elapsedSeconds * 10) * 0.4;
        break;
      case "grabbing":
        break;
    }
  });

  return (
    <group position={props.stationTop}>
      {animation === "rinsing" && (
        // Water stream from the tap.
        <mesh position={[0, 0.25, -0.1]}>
          <cylinderGeometry args={[0.02, 0.02, 0.35, 8]} />
          <meshStandardMaterial color="#7cc8ff" transparent opacity={0.7} />
        </mesh>
      )}
      {animation === "chopping" && (
        // Little carrot pieces on the board.
        <mesh position={[0.12, 0.02, 0]}>
          <boxGeometry args={[0.14, 0.03, 0.05]} />
          <meshStandardMaterial color="#f08a24" />
        </mesh>
      )}
      <group ref={animatedPartRef}>
        {animation === "chopping" && (
          <mesh>
            <boxGeometry args={[0.04, 0.02, 0.28]} />
            <meshStandardMaterial color="#c9d1d9" metalness={0.6} roughness={0.3} />
          </mesh>
        )}
        {(animation === "rinsing" || animation === "loading") && (
          <mesh position={[0, 0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.02, 20]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        )}
        {animation === "stirring" && (
          <mesh position={[0.06, 0.12, 0]} rotation={[0, 0, 0.4]}>
            <cylinderGeometry args={[0.012, 0.012, 0.3, 6]} />
            <meshStandardMaterial color="#9b6b3d" />
          </mesh>
        )}
        {animation === "warming" && (
          <mesh position={[0, 0.06, 0]}>
            <coneGeometry args={[0.07, 0.16, 10]} />
            <meshStandardMaterial color="#ff8a1f" emissive="#ff5a00" emissiveIntensity={0.8} />
          </mesh>
        )}
        {animation === "tying" && (
          <mesh position={[0, 0.15, 0]}>
            <sphereGeometry args={[0.18, 12, 10]} />
            <meshStandardMaterial color="#2f3640" />
          </mesh>
        )}
        {animation === "talking" && (
          <mesh>
            <boxGeometry args={[0.3, 0.16, 0.02]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        )}
        {animation === "changingDiaper" && (
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.25, 0.06, 0.18]} />
            <meshStandardMaterial color="#f5f5f5" />
          </mesh>
        )}
      </group>
    </group>
  );
}

function FloatingHearts({ position }: { readonly position: FloorPosition }) {
  const heartsRef = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (heartsRef.current) {
      heartsRef.current.position.y = 0.9 + ((clock.getElapsedTime() * 0.6) % 0.5);
    }
  });
  return (
    <group ref={heartsRef} position={[position.x, 0.9, position.z]}>
      {[-0.15, 0, 0.15].map((offsetAlongX) => (
        <mesh key={offsetAlongX} position={[offsetAlongX, Math.abs(offsetAlongX), 0]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color="#ff5c8a" emissive="#ff2d6b" emissiveIntensity={0.5} />
        </mesh>
      ))}
    </group>
  );
}

/** A tall chair with a tray; Cyrus is drawn at floor level, so the seat sits just under him. */
function HighChair({ position }: { readonly position: FloorPosition }) {
  return (
    <group position={[position.x, 0, position.z]}>
      {[
        [-0.2, -0.2],
        [0.2, -0.2],
        [-0.2, 0.2],
        [0.2, 0.2],
      ].map(([legX, legZ]) => (
        <mesh key={`${legX},${legZ}`} position={[legX ?? 0, 0.3, legZ ?? 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.6, 6]} />
          <meshStandardMaterial color="#e8d5b5" />
        </mesh>
      ))}
      <mesh position={[0, 0.62, -0.32]}>
        <boxGeometry args={[0.5, 0.04, 0.22]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* Peas on the tray, waiting to be thrown. */}
      {[-0.12, 0, 0.12].map((peaX) => (
        <mesh key={peaX} position={[peaX, 0.66, -0.32]}>
          <sphereGeometry args={[0.025, 8, 6]} />
          <meshStandardMaterial color="#6cc04a" />
        </mesh>
      ))}
    </group>
  );
}

/** A low square pen with mesh-ish slatted sides. */
function Playpen({ position }: { readonly position: FloorPosition }) {
  const halfSideLength = 0.45;
  const sides: { readonly key: string; readonly offset: [number, number, number]; readonly size: [number, number, number] }[] = [
    { key: "north", offset: [0, 0.25, -halfSideLength], size: [halfSideLength * 2, 0.5, 0.03] },
    { key: "south", offset: [0, 0.25, halfSideLength], size: [halfSideLength * 2, 0.5, 0.03] },
    { key: "west", offset: [-halfSideLength, 0.25, 0], size: [0.03, 0.5, halfSideLength * 2] },
    { key: "east", offset: [halfSideLength, 0.25, 0], size: [0.03, 0.5, halfSideLength * 2] },
  ];
  return (
    <group position={[position.x, 0, position.z]}>
      {sides.map((side) => (
        <mesh key={side.key} position={side.offset}>
          <boxGeometry args={side.size} />
          <meshStandardMaterial color="#8fc6e8" transparent opacity={0.55} />
        </mesh>
      ))}
    </group>
  );
}

function SqueakyDuck({ position }: { readonly position: FloorPosition }) {
  const duckRef = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (duckRef.current) {
      // Squeezed and released.
      duckRef.current.scale.y = 0.85 + Math.abs(Math.sin(clock.getElapsedTime() * 8)) * 0.25;
    }
  });
  return (
    <group ref={duckRef} position={[position.x + 0.25, 0, position.z - 0.25]}>
      <mesh position={[0, 0.08, 0]}>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshStandardMaterial color="#ffd43b" />
      </mesh>
      <mesh position={[0, 0.18, -0.04]}>
        <sphereGeometry args={[0.055, 10, 8]} />
        <meshStandardMaterial color="#ffd43b" />
      </mesh>
      <mesh position={[0, 0.17, -0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.025, 0.05, 8]} />
        <meshStandardMaterial color="#ff8a1f" />
      </mesh>
    </group>
  );
}

function LockedOpenablePadlocks({ objectStates }: { readonly objectStates: GameState["objectStates"] }) {
  return (
    <group>
      {interactiveObjectDefinitions.map((objectDefinition) => {
        const objectState = objectStates[objectDefinition.objectIdentifier];
        if (objectDefinition.objectKind !== "openable" || objectState?.objectKind !== "openable" || !objectState.isLocked) {
          return null;
        }
        const { footprint, heightInMetres } = objectDefinition;
        return (
          <mesh
            key={objectDefinition.objectIdentifier}
            position={[footprint.centre.x, heightInMetres * 0.7, footprint.centre.z + footprint.depthAlongZ / 2 + 0.04]}
          >
            <boxGeometry args={[0.1, 0.1, 0.05]} />
            <meshStandardMaterial color="#f2c230" metalness={0.5} roughness={0.35} />
          </mesh>
        );
      })}
    </group>
  );
}
