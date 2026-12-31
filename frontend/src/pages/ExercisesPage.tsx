import { useState } from "react";
import { Link } from "react-router-dom";
import { Muscles } from "../features/Body";
import { request, useRead, useAction } from "../api/client";
import { State, Choice } from "../components/ui/Kit";
import Sheet from "../components/ui/Sheet";
import { confirmAction } from "../utils/confirm";
import { Equipment, MuscleGroup, TrackingType, ExerciseType, type IExercise } from "../types/exercise.types";
type Options = { direct?: boolean; select?: (e: IExercise) => void; alternatives?: string };
export function Picker({ close, ...props }: Options & { close: () => void }) {
    return (
        <Sheet title="Choose exercise" onClose={close}>
            <button className="sheet-close" onClick={close}>
                Close
            </button>
            <Library {...props} />
        </Sheet>
    );
}
export default function Exercises() {
    return <Library />;
}
function Library({ direct, select, alternatives }: Options) {
    const [page, set] = useState(1),
        [filter, apply] = useState(""),
        [preview, view] = useState<IExercise>(),
        [custom, edit] = useState<IExercise | null>();
    const [filtersOpen, showFilters] = useState(false);
    const [privateOpened, loadPrivate] = useState(false);
    const selected = new URLSearchParams(filter);
    const filterCount = [...selected.keys()].filter((key) => key !== "search").length;
    const filterFields = (
        <div className="fields">
            <Choice
                optional
                name="muscleGroup"
                value={selected.get("muscleGroup") ?? ""}
                label="Muscle"
                values={Object.values(MuscleGroup)}
            />
            <Choice
                optional
                label="Equipment"
                name="equipment"
                value={selected.get("equipment") ?? ""}
                values={Object.values(Equipment)}
            />
            <Choice
                optional
                label="Tracking"
                name="trackingType"
                value={selected.get("trackingType") ?? ""}
                values={Object.values(TrackingType)}
            />
            <Choice
                optional
                label="Difficulty"
                name="difficulty"
                value={selected.get("difficulty") ?? ""}
                values={["Beginner", "Intermediate", "Advanced"]}
            />
        </div>
    );
    const preferences = useRead<{ availableEquipment: string[] }>(alternatives ? "/profile" : null);
    const q = useRead<IExercise[]>("/exercises?limit=16&page=" + page + "&" + filter),
        mine = useRead<IExercise[]>(!select && privateOpened ? "/custom-exercises" : null),
        alts = useRead<IExercise[]>(alternatives ? "/exercises/" + alternatives + "/alternatives" : null),
        a = useAction();
    function refresh() {
        mine.reload();
        q.reload();
        edit(undefined);
    }
    return (
        <div className={select ? "stack" : "stack library-page"}>
            <h1>Exercise Library</h1>
            <State query={a} />
            {alternatives && (
                <>
                    <State query={alts} />
                    <h2>Alternatives</h2>
                    {alts.data?.map((e) => (
                        <button key={e.slug} onClick={() => view(e)}>
                            {e.name} · {e.equipment} · {e.primaryMuscles.join(", ")}{" "}
                            {preferences.data?.availableEquipment?.includes(e.equipment) &&
                                " · Your equipment"}
                        </button>
                    ))}
                </>
            )}
            <form
                className="fields panel"
                onSubmit={(e) => {
                    e.preventDefault();
                    const params = new URLSearchParams();
                    new FormData(e.currentTarget).forEach((v, k) => {
                        if (v) params.set(k, String(v));
                    });
                    if (!select && !filtersOpen) {
                        for (const [key, value] of selected) if (key !== "search") params.set(key, value);
                    }
                    showFilters(false);
                    apply(params.toString());
                    set(1);
                }}
            >
                <label>
                    Search
                    <input name="search" type="search" placeholder="Exercise name" />
                </label>
                {select ? (
                    <details>
                        <summary>Filters</summary>
                        {filterFields}
                    </details>
                ) : (
                    <>
                        <button type="button" aria-haspopup="dialog" onClick={() => showFilters(true)}>
                            Filters{filterCount > 0 && " (" + filterCount + ")"}
                        </button>
                        {filtersOpen && (
                            <Sheet title="Exercise filters" onClose={() => showFilters(false)}>
                                {filterFields}

                                <div className="stack">
                                    <button className="cta" type="submit">
                                        Apply filters
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            const search = new FormData(e.currentTarget.form!).get("search");
                                            apply(
                                                search ? "search=" + encodeURIComponent(String(search)) : "",
                                            );
                                            set(1);
                                            showFilters(false);
                                        }}
                                    >
                                        Clear filters
                                    </button>
                                    <button type="button" onClick={() => showFilters(false)}>
                                        Cancel
                                    </button>
                                </div>
                            </Sheet>
                        )}
                    </>
                )}
                <button className="cta">Search library</button>
            </form>
            {!select && (
                <details
                    className="panel private-library"
                    onToggle={(e) => {
                        if (e.currentTarget.open) loadPrivate(true);
                    }}
                >
                    <summary>Private exercises</summary>
                    <State query={mine} />
                    <button onClick={() => edit(null)}>New private exercise</button>
                    {mine.data?.map((e) => (
                        <div className="row13" key={e.slug}>
                            {e.name}
                            <button onClick={() => edit(e)}>Edit</button>
                            <button
                                onClick={() =>
                                    a.run(async () => {
                                        if (await confirmAction("Archive " + e.name + "?")) {
                                            await request("/custom-exercises/" + e._id, "DELETE");
                                            refresh();
                                        }
                                    })
                                }
                            >
                                Archive
                            </button>
                        </div>
                    ))}
                    {custom !== undefined && (
                        <form
                            key={custom?.slug || "new"}
                            className="fields"
                            onSubmit={(e) => {
                                e.preventDefault();
                                const data = Object.fromEntries(new FormData(e.currentTarget));
                                a.run(async () => {
                                    await request(
                                        "/custom-exercises" + (custom ? "/" + custom._id : ""),
                                        custom ? "PATCH" : "POST",
                                        {
                                            ...data,
                                            primaryMuscles: [
                                                data.primaryMuscles,
                                                ...(custom?.primaryMuscles.slice(1) || []),
                                            ],
                                            instructions: String(data.instructions)
                                                .split("\n")
                                                .filter((v) => v.trim()),
                                            perSide: !!data.perSide,
                                            category: ["Compound", "Isolation"].includes(
                                                String(data.exerciseType),
                                            )
                                                ? "Strength"
                                                : data.exerciseType,
                                        },
                                    );
                                    refresh();
                                });
                            }}
                        >
                            <label>
                                Name
                                <input required name="name" defaultValue={custom?.name} />
                            </label>
                            <Choice
                                label="Primary muscle"
                                values={Object.values(MuscleGroup)}
                                name="primaryMuscles"
                                value={custom?.primaryMuscles[0]}
                            />
                            <Choice
                                label="Equipment"
                                name="equipment"
                                values={Object.values(Equipment)}
                                value={custom?.equipment}
                            />
                            <Choice
                                label="Type"
                                name="exerciseType"
                                values={Object.values(ExerciseType)}
                                value={custom?.exerciseType}
                            />
                            <Choice
                                label="Tracking"
                                name="trackingType"
                                values={Object.values(TrackingType)}
                                value={custom?.trackingType}
                            />
                            <Choice
                                name="movementPattern"
                                label="Movement"
                                values={[
                                    "Horizontal Push",
                                    "Vertical Push",
                                    "Horizontal Pull",
                                    "Vertical Pull",
                                    "Squat",
                                    "Hinge",
                                    "Lunge",
                                    "Hip Extension",
                                    "Hip Abduction",
                                    "Hip Adduction",
                                    "Knee Flexion",
                                    "Knee Extension",
                                    "Plantar Flexion",
                                    "Shoulder Abduction",
                                    "Shoulder Adduction",
                                    "Shoulder Elevation",
                                    "Elbow Flexion",
                                    "Elbow Extension",
                                    "Wrist Flexion",
                                    "Wrist Extension",
                                    "Core Flexion",
                                    "Core Stability",
                                    "Carry",
                                    "Locomotion",
                                    "Stretch",
                                    "Rotation",
                                ]}
                                value={custom?.movementPattern}
                            />
                            <Choice
                                name="difficulty"
                                label="Difficulty"
                                values={["Beginner", "Intermediate", "Advanced"]}
                                value={custom?.difficulty}
                            />
                            <label>
                                Instructions, one step per line
                                <textarea
                                    name="instructions"
                                    required
                                    defaultValue={custom?.instructions?.join("\n")}
                                />
                            </label>
                            <label>
                                <input type="checkbox" name="perSide" defaultChecked={custom?.perSide} />
                                Track each side
                            </label>
                            <button>Save exercise</button>
                        </form>
                    )}
                </details>
            )}
            <State query={q} />
            {q.response && <p>Total exercises: {q.response.pagination?.total ?? q.data?.length}</p>}
            <section className="panel catalog">
                {q.data?.length === 0 && <p>No matches. Try a different name or remove a filter.</p>}
                {q.data?.map((e) => (
                    <div key={e.slug} className="between">
                        <div className="row13">
                            <Muscles names={e.primaryMuscles} />
                            <div>
                                <Link className="tap" to={"/exercises/" + e.slug}>
                                    {e.name}
                                </Link>
                                <p className="muted">
                                    {e.equipment} · {e.primaryMuscles.join(", ")}
                                </p>
                            </div>
                        </div>
                        <button onClick={() => view(e)}>Preview</button>
                        {direct && select && <button onClick={() => select(e)}>Select</button>}
                    </div>
                ))}
            </section>
            <div className="between">
                <button disabled={page === 1} onClick={() => set(page - 1)}>
                    Previous
                </button>
                {page}
                <button
                    disabled={page >= (q.response?.pagination?.totalPages || 1)}
                    onClick={() => set(page + 1)}
                >
                    Next
                </button>
            </div>
            {preview && (
                <Sheet title={preview.name} onClose={() => view(undefined)}>
                    <div className="stack">
                        <Muscles names={preview.primaryMuscles} size={132} />
                        <p>
                            {preview.equipment} · {preview.trackingType}
                        </p>
                        <p>{preview.primaryMuscles.join(", ")}</p>
                        {preview.instructions?.map((i) => (
                            <p key={i}>{i}</p>
                        ))}
                        {select && (
                            <button className="cta" onClick={() => select(preview)}>
                                Select exercise
                            </button>
                        )}
                        <Link className="tap" to={"/exercises/" + preview.slug}>
                            View details
                        </Link>
                        <button className="sheet-close" onClick={() => view(undefined)}>
                            Back
                        </button>
                    </div>
                </Sheet>
            )}
        </div>
    );
}
