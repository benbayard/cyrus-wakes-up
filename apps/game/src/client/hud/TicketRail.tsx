import {
  getItemsTheParentIsCarrying,
  getNextStepOfTicket,
  getStationDisplayName,
  type PlayerRole,
  powerUpDisplayNames,
  taskDefinitions,
} from "@cyrus/shared/game-rules";
import { useGameClientStore } from "../state/game-client-store.ts";
import "./ticket-rail.css";

/**
 * The Overcooked-style order rail across the top of the screen. Both players see it:
 * the parent to know what to do next, Cyrus to know where to cause trouble.
 *
 * Each ticket shows the job, the next station to go to (or what you're carrying there),
 * a countdown bar that turns red when it's nearly out, and the power-up it pays.
 */
const rewardIcons: Readonly<Record<keyof typeof powerUpDisplayNames, string>> = {
  cabinetLock: "🔒",
  drawerLatch: "🗝️",
  pacifier: "🍼",
  babyGate: "🚧",
  playpen: "🧺",
  highChair: "🪑",
  squeakyToy: "🦆",
  fancyCoffee: "☕",
};

export function TicketRail({ myRole }: { readonly myRole: PlayerRole }) {
  const latestGameState = useGameClientStore((state) => state.latestGameState);
  if (!latestGameState || latestGameState.taskTickets.length === 0) {
    return null;
  }
  const itemsBeingCarried = getItemsTheParentIsCarrying(latestGameState);

  return (
    <div className="ticket-rail" data-testid="ticket-rail">
      {latestGameState.taskTickets.map((taskTicket) => {
        const taskDefinition = taskDefinitions[taskTicket.taskType];
        const nextStep = getNextStepOfTicket(taskTicket);
        const fractionOfTimeLeft = taskTicket.millisecondsRemaining / taskDefinition.ticketDurationInMilliseconds;
        return (
          <div
            key={taskTicket.ticketNumber}
            className={`task-ticket${fractionOfTimeLeft < 0.25 ? " task-ticket-urgent" : ""}`}
            data-testid="task-ticket"
          >
            <div className="task-ticket-title">
              <span aria-hidden="true">{taskDefinition.ticketIcon}</span> {taskDefinition.displayName}
            </div>
            <div className="task-ticket-step">
              {nextStep ? `→ ${getStationDisplayName(nextStep.stationIdentifier)}` : ""}
              <span className="task-ticket-steps-done">
                {" "}
                {taskTicket.completedStepCount}/{taskDefinition.steps.length}
              </span>
            </div>
            <div className="task-ticket-timer-track">
              <div className="task-ticket-timer-fill" style={{ width: `${fractionOfTimeLeft * 100}%` }} />
            </div>
            <div className="task-ticket-reward" title={powerUpDisplayNames[taskTicket.rewardPowerUp]}>
              {myRole === "parent" ? "Earns " : "Parent earns "}
              <span aria-hidden="true">{rewardIcons[taskTicket.rewardPowerUp]}</span>
            </div>
          </div>
        );
      })}
      {myRole === "parent" && itemsBeingCarried.length > 0 && (
        <div className="task-ticket-carrying">Carrying: {itemsBeingCarried.join(", ")}</div>
      )}
    </div>
  );
}
