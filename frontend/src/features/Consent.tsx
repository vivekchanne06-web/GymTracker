import { useAction, useRead, request } from "../api/client";
import { State } from "../components/ui/Kit";
export type ConsentData = {
    state: { enabled: boolean; revision: number; status: string };
    disclosure: {
        version: string;
        purpose: string;
        processing: string;
        risks: string;
        withdrawal: string;
        dataShared: string[];
        dataExcluded: string[];
        model: string;
        providerDataPolicyUrl: string;
    };
};
export default function Consent({ data, onChange, onDecline }: {
    data?: ConsentData;
    onChange?: () => void;
    onDecline?: () => void;
}) {
    const q = useRead<ConsentData>(data ? null : "/ai/consent"),
        a = useAction();
    const details = data ?? q.data;
    if (!details) return <State query={q} />;
    const { state, disclosure: d } = details;
    return (
        <section className="panel">
            <h2>AI personalization · {state.enabled ? "On" : "Off"}</h2>
            <p>{d.purpose}</p>
            <p>{d.processing}</p>
            <a href={d.providerDataPolicyUrl} target="_blank" rel="noreferrer">Groq data controls</a>
            <details>
                <summary>Data shared and excluded · {d.model}</summary>
                <h3>Shared</h3>
                {d.dataShared.map((s) => (
                    <p key={s}>{s}</p>
                ))}
                <h3>Excluded</h3>
                {d.dataExcluded.map((s) => (
                    <p key={s}>{s}</p>
                ))}
            </details>
            <p>{d.risks}</p>
            <p>{d.withdrawal}</p>
            <State query={a} />
            <button
                type="button"
                disabled={a.busy}
                onClick={() =>
                    a.run(async () => {
                        await request(
                            "/ai/consent",
                            state.enabled ? "DELETE" : "PUT",
                            state.enabled
                                ? undefined
                                : {
                                      accepted: true,
                                      expectedRevision: state.revision,
                                      disclosureVersion: d.version,
                                  },
                        );
                        if (!data) q.reload();
                        onChange?.();
                    })
                }
            >
                {state.enabled ? "Revoke consent" : "I agree to share this data and enable AI"}
            </button>
            {!state.enabled && onDecline && (
                <button type="button" disabled={a.busy} onClick={onDecline}>Continue without AI</button>
            )}
        </section>
    );
}
