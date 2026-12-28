import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Maximize, Minimize, MapPin, Move, Plus } from "lucide-react";
// counts: open issues per block name, from GET /api/public/map.
type Props = { counts: Record<string, number>; open: (block: string) => void; report?: () => void };
import type { ViewHandle } from "./View3D";
import { centreYaw, exitYaw, source, stopById, stops, type Exit, type Stop } from "./walkStops";

const Scene = lazy(() => import("./View3D"));

// Arrows sit on a ring on the ground and turn with the view, as they do in Street View.
function GroundArrow({ exit, angle, go }: { exit: Exit; angle: number; go: (e: Exit) => void }) {
  const a = (angle * Math.PI) / 180;
  const style = {
    left: `${50 + Math.sin(a) * 33}%`,
    bottom: `${68 + Math.cos(a) * 62}px`,
    "--spin": `${angle}deg`,
    "--size": 0.94 + Math.cos(a) * -0.06,
  } as CSSProperties;
  return (
    <button className="groundArrow" style={style} onClick={() => go(exit)} aria-label={`Go to ${exit.label}`}>
      <span className="chevron">
        <svg viewBox="0 0 100 70" aria-hidden="true">
          <path d="M50 4 96 48 80 64 50 36 20 64 4 48Z" />
        </svg>
      </span>
      <span className="arrowLabel">{exit.label}</span>
    </button>
  );
}
function RouteMap({ stop, bearing, jump }: { stop: Stop; bearing: number; jump: (id: string) => void }) {
  return (
    <div className="routeMap">
      <svg viewBox="10 10 985 440" role="group" aria-label="Campus route, north at the top">
        <image href="/campus-plan.svg" x="-163" y="-192" width="1326" height="824" />
        {stops.flatMap((s) =>
          s.exits.filter((e) => s.id < e.to).map((e) => {
            const to = stopById(e.to).at;
            return <line key={s.id + e.to} x1={s.at[0]} y1={s.at[1]} x2={to[0]} y2={to[1]} />;
          }),
        )}
        {stops.map((s) => (
          <circle key={s.id} cx={s.at[0]} cy={s.at[1]} r="9" onClick={() => jump(s.id)}>
            <title>{s.name}</title>
          </circle>
        ))}
        <g className="youAreHere" transform={`translate(${stop.at[0]} ${stop.at[1]})`}>
          <path d="M0 0 -26 -58A64 64 0 0 1 26 -58Z" transform={`rotate(${bearing})`} />
          <circle r="11" />
        </g>
      </svg>
    </div>
  );
}
export default function Walk({ counts, open, report }: Props) {
  const [stop, setStop] = useState(() => stopById("steps"));
  const [yaw, setYaw] = useState(() => centreYaw(stop));
  const [move, setMove] = useState("ahead");
  const [hint, setHint] = useState(true);
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const scene = useRef<ViewHandle>(null);
  const active = counts[stop.block === "Mechanical" ? "Mechanical Block" : stop.block] ?? 0;
  const bearing = stop.heading + (stop.pano ? yaw : yaw - centreYaw(stop));

  const travel = useCallback((id: string, dir: string) => {
    const next = stopById(id);
    setMove(dir);
    setStop(next);
    setYaw(centreYaw(next));
  }, []);
  // Fetch the next views early so a step never waits on the network.
  useEffect(() => {
    stop.exits.map((e) => stopById(e.to)).forEach((s) => {
      if (!s.embed) new Image().src = source(s);
    });
  }, [stop]);
  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === root.current && !!root.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const go = (e: Exit) => {
    travel(e.to, e.dir);
    view.current?.focus({ preventScroll: true });
  };
  return (
    <div className="walk" ref={root}>
      <div
        className="walkView"
        ref={view}
        tabIndex={0}
        role="group"
        aria-label={`${stop.name}. ${stop.note} Up and down arrows walk, left and right arrows look around.`}
        onPointerMove={(e) => e.buttons && setHint(false)}
        onKeyDown={(e) => {
          const exit = (d: string) => stop.exits.find((x) => x.dir === d);
          const found =
            e.key === "ArrowUp"
              ? exit("ahead") ?? exit("left") ?? exit("right")
              : e.key === "ArrowDown"
                ? exit("back") ?? exit("right")
                : undefined;
          if (found) go(found);
          else if (e.key === "ArrowLeft") scene.current?.nudge(-12, 0);
          else if (e.key === "ArrowRight") scene.current?.nudge(12, 0);
          else return;
          e.preventDefault();
        }}
      >
        {stop.embed ? (
          <iframe
            className="streetView"
            src={stop.embed}
            title="Google Street View outside the college gate"
            allowFullScreen
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <Suspense fallback={<img className="flatView" src={source(stop)} alt="" />}>
            <Scene ref={scene} stop={stop} dir={move} onTurn={setYaw} />
          </Suspense>
        )}
        <div className={"arrows" + (stop.embed ? " onGoogle" : "")}>
          {stop.exits.map((e) => (
            <GroundArrow key={stop.id + e.to} exit={e} angle={exitYaw(stop, e) - yaw} go={go} />
          ))}
        </div>
        {hint && !stop.embed && (
          <p className="walkHint">
            <Move /> Drag to look around
          </p>
        )}
        <button
          className="mapTool walkFull"
          aria-label={full ? "Exit full screen" : "Full screen walk"}
          onClick={() => (full ? document.exitFullscreen() : root.current?.requestFullscreen?.())}
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
      <aside className="walkPanel" aria-label="Where you are">
        <RouteMap stop={stop} bearing={bearing} jump={(id) => travel(id, "ahead")} />
        <div className="walkInfo">
          <div aria-live="polite">
            <h2>{stop.name}</h2>
            {stop.sign && (
              <ul className="signs">
                {stop.sign.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            )}
            <p>{stop.note}</p>
            {stop.approx && (
              <p className="approx">
                <MapPin /> Map position is approximate
              </p>
            )}
          </div>
          <label className="jump">
            Jump to a place
            <select value={stop.id} onChange={(e) => travel(e.target.value, "ahead")}>
              {stops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="walkActions">
            {report && (
              <button className="primary" onClick={report}>
                <Plus /> Report here
              </button>
            )}
            <button className="secondary" onClick={() => open(stop.block)}>
              {active ? `${active} open issue${active === 1 ? "" : "s"}` : "View issues"} <ArrowRight />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
