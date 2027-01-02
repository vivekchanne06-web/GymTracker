import { notify } from "../../utils/notify";
import { confirmAction } from "../../utils/confirm";
import type { FormEvent } from "react";

import {
    CardioType,
    CardioIntensity
} from "../../types/workoutPlan.types";

import type {
    IWorkoutSession,
    ICardioSession,
    AddCardioInput
} from "../../types/workoutSession.types";

import type {
    useWorkoutSession
} from "../../hooks/useWorkoutSession";


interface CardioFormProps {
    scope: string;
    cardio?: ICardioSession;
    disabled: boolean;
    onSave: (data: AddCardioInput) => Promise<boolean>;
}


// ==================== CARDIO FORM ====================

function CardioForm({
    scope,
    cardio,
    disabled,
    onSave
}: CardioFormProps) {

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>
    ) => {

        event.preventDefault();

        if (disabled) return;

        const form = event.currentTarget;

        const formData = new FormData(form);

        const data: AddCardioInput = {
            type: formData.get("type") as CardioType,

            intensity: formData.get("intensity") as CardioIntensity,

            durationMinutes: Number(
                formData.get("durationMinutes")
            ),

            notes: String(formData.get("notes") ?? "").trim()
        };

        const optionalFields = [
            "speed",
            "incline",
            "resistance",
            "distance"
        ] as const;

        for (const field of optionalFields) {

            const value = formData.get(field);

            if (typeof value === "string" && value.trim()) {

                data[field] = Number(value);

            }

        }

        const success = await onSave(data);

        if (success && !cardio) {
            form.reset();
        }

    };


    return (

        <form data-draft={scope}
            onSubmit={event => void handleSubmit(event)}
            className="space-y-3 rounded-input border border-border p-4"
        >

            <fieldset disabled={disabled} className="space-y-3">

                {/* Cardio type */}

                <label className="block">

                    Cardio Type

                    <select
                        name="type"
                        defaultValue={cardio?.type ?? CardioType.TREADMILL}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    >

                        {Object.values(CardioType).map(type => (

                            <option key={type} value={type}>
                                {type}
                            </option>

                        ))}

                    </select>

                </label>


                {/* Intensity */}

                <label className="block">

                    Intensity

                    <select
                        name="intensity"
                        defaultValue={
                            cardio?.intensity ?? CardioIntensity.MODERATE
                        }
                        className="block w-full rounded-input border border-border bg-background p-3"
                    >

                        {Object.values(CardioIntensity).map(intensity => (

                            <option key={intensity} value={intensity}>
                                {intensity}
                            </option>

                        ))}

                    </select>

                </label>


                {/* Duration */}

                <label className="block">

                    Duration (minutes)

                    <input
                        name="durationMinutes"
                        type="number"
                        min={1 / 60}
                        step="any"
                        required
                        defaultValue={cardio?.durationMinutes ?? 15}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Optional numeric fields */}

                <div className="grid grid-cols-2 gap-3">

                    {([
                        { name: "speed", label: "Speed (km/h)" },
                        { name: "incline", label: "Incline (%)" },
                        { name: "resistance", label: "Resistance" },
                        { name: "distance", label: "Distance (km)" }
                    ] as const).map(field => (

                        <label key={field.name}>

                            {field.label}

                            <input
                                name={field.name}
                                type="number"
                                min={0}
                                step="any"
                                defaultValue={cardio?.[field.name] ?? ""}
                                className="block w-full rounded-input border border-border bg-background p-3"
                            />

                        </label>

                    ))}

                </div>


                {/* Notes */}

                <textarea
                    name="notes"
                    defaultValue={cardio?.notes ?? ""}
                    aria-label="Cardio notes" placeholder="Cardio notes..."
                    rows={3}
                    className="w-full rounded-input border border-border bg-background p-3"
                />


                <button
                    type="submit"
                    className="rounded-button bg-primary px-4 py-3 text-primary-foreground"
                >

                    {cardio ? "Update Cardio" : "Add Cardio"}

                </button>

            </fieldset>

        </form>

    );

}


// ==================== WORKOUT CARDIO ====================

interface WorkoutCardioProps {
    clear: (key: string) => void;
    session: IWorkoutSession;
    workout: ReturnType<typeof useWorkoutSession>;
}


export default function WorkoutCardio({
    clear,
    session,
    workout
}: WorkoutCardioProps) {

    const disabled = workout.busy || workout.needsRefresh;

    const totalMinutes = session.cardio.reduce(
        (total, cardio) => total + cardio.durationMinutes,
        0
    );

    const totalDistance = session.cardio.reduce(
        (total, cardio) => total + (cardio.distance ?? 0),
        0
    );


    return (

        <section className="space-y-4 rounded-card bg-surface p-4">

            <h2 className="text-xl font-bold">
                Cardio
            </h2>

            <p>Total sessions: {session.cardio.length}</p>

            <p>Total duration: {totalMinutes.toFixed(1)} min</p>

            <p>Total distance: {totalDistance.toFixed(2)} km</p>


            {/* Existing cardio sessions */}

            {session.cardio.map((cardio, index) => (

                <article
                    key={`${session.cardio.length}-${index}`}
                    className="space-y-3"
                >

                    <h3 className="font-semibold">

                        {index + 1}. {cardio.type}

                    </h3>

                    <CardioForm
                        scope={`cardio-${index}`}
                        cardio={cardio}
                        disabled={disabled}
                        onSave={async data => {

                            const result = await workout.updateCardio(
                                index,
                                data
                            );
                            if (result) clear("cardio-" + index);

                            return result !== null;

                        }}
                    />

                    <button
                        disabled={disabled}
                        onClick={async () => {

                            if (await confirmAction("Remove this cardio session?")) {

                                void workout.removeCardio(index).then(result => {
                                    if (result) clear("remove-" + index);
                                });

                            }

                        }}
                        className="text-danger"
                    >
                        Remove Cardio
                    </button>

                </article>

            ))}


            {/* Add new cardio */}

            <h3 className="font-semibold">
                Add Cardio Session
            </h3>

            <CardioForm scope="new-cardio"
                disabled={disabled}
                onSave={async data => {

                    const result = await workout.addCardio(data);
                    if (result) clear("new-cardio");
                    if (result) notify("Cardio saved");

                    return result !== null;

                }}
            />

        </section>

    );

}
