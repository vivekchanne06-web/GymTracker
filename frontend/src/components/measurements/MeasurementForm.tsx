import type { FormEvent } from "react";

import type {
    IBodyMeasurement,
    CreateBodyMeasurementInput
} from "../../types/bodyMeasurement.types";

import { getIndiaDate } from "../../utils/date";


interface MeasurementFormProps {
    measurement?: IBodyMeasurement;
    disabled: boolean;
    onSave: (data: CreateBodyMeasurementInput) => Promise<boolean>;
    onCancel?: () => void;
}


const measurementFields = [
    { name: "waist", label: "Waist" },
    { name: "neck", label: "Neck" },
    { name: "hip", label: "Hip" },
    { name: "chest", label: "Chest" },
    { name: "shoulders", label: "Shoulders" },
    { name: "arms", label: "Arms" },
    { name: "thighs", label: "Thighs" },
    { name: "calves", label: "Calves" }
] as const;


export default function MeasurementForm({
    measurement,
    disabled,
    onSave,
    onCancel
}: MeasurementFormProps) {

    const initialDate = measurement
        ? getIndiaDate(new Date(measurement.date))
        : getIndiaDate();


    // ==================== SUBMIT ====================

    const handleSubmit = async (
        event: FormEvent<HTMLFormElement>
    ) => {

        event.preventDefault();

        if (disabled) return;

        const form = event.currentTarget;

        const formData = new FormData(form);

        const date = String(formData.get("date"));

        const data: CreateBodyMeasurementInput = {

            date: measurement && date === initialDate
                ? measurement.date
                : date,

            weight: Number(formData.get("weight")),

            notes: String(
                formData.get("notes") ?? ""
            ).trim()

        };


        for (const field of measurementFields) {

            const value = formData.get(field.name);

            if (typeof value === "string" && value.trim()) {

                data[field.name] = Number(value);

            }

        }


        const bodyFat = formData.get("bodyFatPercentage");

        if (typeof bodyFat === "string" && bodyFat.trim()) {

            data.bodyFatPercentage = Number(bodyFat);

        }


        const success = await onSave(data);

        if (success && !measurement) {

            form.reset();

        }

    };


    // ==================== FORM ====================

    return (

        <form
            onSubmit={event => void handleSubmit(event)}
            className="space-y-4"
        >

            <fieldset disabled={disabled} className="space-y-4">

                {/* Measurement date */}

                <label className="block space-y-1">

                    <span>Date</span>

                    <input
                        name="date"
                        type="date"
                        required
                        defaultValue={initialDate}
                        max={getIndiaDate()}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Weight */}

                <label className="block space-y-1">

                    <span>Body Weight (kg)</span>

                    <input
                        name="weight"
                        type="number"
                        min={1}
                        step="any"
                        required
                        defaultValue={measurement?.weight ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Body circumferences */}

                <div className="grid grid-cols-2 gap-3">

                    {measurementFields.map(field => (

                        <label key={field.name} className="space-y-1">

                            <span>{field.label} (inches)</span>

                            <input
                                name={field.name}
                                type="number"
                                min={1}
                                step="any"
                                defaultValue={measurement?.[field.name] ?? ""}
                                className="block w-full rounded-input border border-border bg-background p-3"
                            />

                        </label>

                    ))}

                </div>


                {/* Body fat percentage */}

                <label className="block space-y-1">

                    <span>Body Fat Percentage (optional)</span>

                    <input
                        name="bodyFatPercentage"
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        defaultValue={measurement?.bodyFatPercentage ?? ""}
                        className="block w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Notes */}

                <label className="block space-y-1">

                    <span>Notes</span>

                    <textarea
                        name="notes"
                        rows={3}
                        defaultValue={measurement?.notes ?? ""}
                        placeholder="Measurement notes..."
                        className="w-full rounded-input border border-border bg-background p-3"
                    />

                </label>


                {/* Actions */}

                <div className="flex flex-wrap gap-3">

                    <button
                        type="submit"
                        className="rounded-button bg-primary px-5 py-3 text-primary-foreground"
                    >

                        {measurement
                            ? "Update Measurement"
                            : "Save Measurement"}

                    </button>


                    {onCancel && (

                        <button
                            type="button"
                            onClick={onCancel}
                            className="rounded-button bg-fill px-5 py-3"
                        >
                            Cancel
                        </button>

                    )}

                </div>

            </fieldset>

        </form>

    );

}