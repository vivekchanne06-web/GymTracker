import {
    MovementPattern as P, ExerciseCategory as C, Difficulty as D,
    ExerciseType as T, type IExercise
} from "../types/exercise.types.ts";

type Metadata = Pick<IExercise, "category" | "difficulty" | "movementPattern" | "instructions" | "perSide" | "isActive">;
type MovementGroup = [P, string, string, string];

// Every permanent slug has an explicit movement classification and instructions.
const groups: MovementGroup[] = [
    [P.HORIZONTAL_PUSH, "barbell-bench-press dumbbell-bench-press chest-press-machine decline-bench-press incline-dumbbell-press incline-barbell-press incline-chest-press-machine close-grip-bench-press",
        "Set feet securely and keep your upper back steady.", "Lower the bar or handles with control, then press without bouncing."],
    [P.HORIZONTAL_PUSH, "push-ups diamond-push-ups incline-push-ups",
        "Set hands securely and keep your body straight.", "Lower your chest toward your hands, then press back up."],
    [P.VERTICAL_PUSH, "parallel-bar-dips", "Support yourself on parallel bars with shoulders stable.", "Bend your elbows within a comfortable range, then press back up."],
    [P.VERTICAL_PUSH, "dumbbell-shoulder-press barbell-overhead-press machine-shoulder-press kettlebell-press band-overhead-press",
        "Brace your torso and begin near shoulder height.", "Press overhead with control, then lower to shoulder height."],
    [P.VERTICAL_PUSH, "pike-push-ups", "Raise hips into a pike with hands planted.", "Lower your head between your hands by bending elbows, then press up."],
    [P.VERTICAL_PUSH, "wall-handstand", "Set hands near a wall and enter the supported position with assistance if needed.", "Hold with control, then exit before losing balance."],
    [P.SHOULDER_ADDUCTION, "cable-chest-fly pec-deck-fly dumbbell-fly", "Keep elbows slightly bent.", "Bring arms together in an arc, then return with control."],
    [P.SHOULDER_ABDUCTION, "dumbbell-lateral-raise cable-lateral-raise machine-lateral-raise", "Start with arms by your sides.", "Raise arms outward without shrugging, then lower slowly."],
    [P.HORIZONTAL_PULL, "reverse-pec-deck cable-rear-delt-fly dumbbell-rear-delt-fly band-pull-apart", "Brace your torso and keep elbows slightly bent.", "Move arms outward, then return under control."],
    [P.HORIZONTAL_PULL, "face-pull", "Set the rope near face height and brace your stance.", "Pull toward your face with elbows out, then release slowly."],
    [P.VERTICAL_PULL, "pull-ups chin-ups assisted-pull-ups", "Grip the bar and engage your shoulders; use assistance when needed.", "Pull your chest upward, then lower under control."],
    [P.VERTICAL_PULL, "lat-pulldown neutral-grip-pulldown band-pulldown", "Set your grip overhead and brace your torso.", "Pull elbows down toward your ribs, then return slowly."],
    [P.VERTICAL_PULL, "scapular-pull-ups", "Hang from the bar with elbows straight.", "Draw shoulders down to lift slightly, then return."],
    [P.HORIZONTAL_PULL, "mid-row-machine seated-cable-row single-arm-dumbbell-row barbell-row chest-supported-dumbbell-row band-row inverted-row", "Keep your torso steady and start with arms extended.", "Draw elbows back toward the torso, then extend with control."],
    [P.SHOULDER_ELEVATION, "dumbbell-shrugs barbell-shrugs cable-shrugs", "Hold the load by your sides or in front.", "Lift shoulders straight up, then lower without rolling them."],
    [P.HINGE, "conventional-deadlift romanian-deadlift dumbbell-romanian-deadlift kettlebell-deadlift", "Brace your torso and hinge at the hips with a neutral back.", "Drive through your hips to return upright without overextending."],
    [P.HINGE, "back-extension", "Set the support below your hips and brace your torso.", "Hinge forward, then extend your hips until your torso is aligned with your legs."],
    [P.HINGE, "kettlebell-swing", "Hold the bell with both hands and hinge at the hips.", "Drive hips forward to swing the bell, then hinge as it descends."],
    [P.CORE_STABILITY, "bird-dog", "Start on hands and knees and brace your trunk.", "Extend opposite arm and leg while keeping the torso steady, then alternate."],
    [P.CORE_STABILITY, "dead-bug", "Lie on your back with arms and knees raised.", "Lower opposite arm and leg while keeping your trunk steady, then alternate."],
    [P.ELBOW_FLEXION, "straight-bar-curl ez-bar-curl dumbbell-curl cable-curl preacher-curl-machine ez-bar-preacher-curl dumbbell-preacher-curl dumbbell-hammer-curl rope-hammer-curl incline-dumbbell-curl concentration-curl reverse-ez-bar-curl band-curl",
        "Keep upper arms supported or steady.", "Bend elbows to lift the resistance, then lower slowly."],
    [P.ELBOW_EXTENSION, "rope-pushdown straight-bar-pushdown v-bar-pushdown overhead-cable-extension overhead-dumbbell-extension skull-crusher band-triceps-extension",
        "Keep upper arms steady in the starting position.", "Straighten elbows against resistance, then bend under control."],
    [P.WRIST_FLEXION, "dumbbell-wrist-curl barbell-wrist-curl", "Support forearms with palms upward.", "Curl wrists up, then lower slowly."],
    [P.WRIST_EXTENSION, "reverse-dumbbell-wrist-curl reverse-barbell-wrist-curl", "Support forearms with palms downward.", "Extend wrists upward, then lower slowly."],
    [P.CARRY, "farmers-walk", "Grip a load in each hand and stand tall.", "Walk steadily without leaning or letting shoulders collapse."],
    [P.CORE_STABILITY, "dead-hang", "Grip an overhead bar securely.", "Hang for the desired duration while keeping shoulders comfortable."],
    [P.CORE_STABILITY, "plate-pinch-hold", "Pinch the plate securely between fingers and thumb.", "Hold with wrists steady and set down before grip fails."],
    [P.SQUAT, "barbell-squat hack-squat goblet-squat leg-press assisted-pistol-squat bodyweight-squat kettlebell-goblet-squat", "Set feet securely and brace your torso.", "Bend hips and knees within a controlled range, then drive back to the start."],
    [P.LUNGE, "bulgarian-split-squat walking-lunges reverse-lunges bodyweight-reverse-lunge step-ups", "Stabilize on the working leg with knee aligned with the foot.", "Lower in control, then drive through the working foot; repeat evenly."],
    [P.KNEE_EXTENSION, "leg-extension", "Adjust the seat and pad to align knees with the pivot.", "Extend knees, then lower under control."],
    [P.KNEE_FLEXION, "seated-leg-curl lying-leg-curl standing-leg-curl", "Align the knee with the machine pivot and secure the pad.", "Bend the knee against resistance, then straighten slowly."],
    [P.HIP_EXTENSION, "barbell-hip-thrust machine-hip-thrust glute-bridge", "Position feet flat and brace your torso.", "Drive hips upward without arching the lower back, then lower slowly."],
    [P.HIP_EXTENSION, "cable-glute-kickback", "Attach the cuff and hold a stable support.", "Move the working leg back from the hip without arching your back."],
    [P.HIP_ABDUCTION, "hip-abduction-machine band-lateral-walk", "Brace your torso and keep knees and feet aligned.", "Move outward against resistance, then return with control."],
    [P.HIP_ADDUCTION, "hip-adduction-machine", "Adjust machine pads and sit upright.", "Bring thighs together and return slowly."],
    [P.PLANTAR_FLEXION, "standing-calf-raise dumbbell-calf-raise leg-press-calf-raise seated-calf-raise single-leg-calf-raise", "Keep forefoot supported and ankles stable.", "Raise heels, then lower in control."],
    [P.CORE_FLEXION, "abdominal-crunch-machine cable-crunch floor-crunch", "Brace abdomen and position arms comfortably.", "Curl ribs toward pelvis, then return slowly."],
    [P.CORE_FLEXION, "hanging-leg-raise hanging-knee-raise reverse-crunch", "Start with your legs controlled and abdomen braced.", "Raise knees or legs using your abdomen without swinging."],
    [P.CORE_STABILITY, "plank side-plank hollow-body-hold tuck-l-sit", "Set up in the hold position with your torso braced.", "Maintain the position while breathing steadily; stop before form breaks."],
    [P.CORE_STABILITY, "pallof-press", "Stand side-on to resistance with hands at your chest.", "Press forward without rotating your torso, then return."],
    [P.LOCOMOTION, "treadmill-walk treadmill-run outdoor-walk outdoor-run elliptical stair-climber", "Start at an easy pace with a stable stride.", "Increase pace gradually and finish by slowing down."],
    [P.LOCOMOTION, "stationary-bike", "Adjust the seat so your knee remains slightly bent at the bottom of the pedal stroke.", "Pedal smoothly and select manageable resistance."],
    [P.LOCOMOTION, "rowing-ergometer", "Begin with knees bent and arms straight.", "Drive with legs, then hips and arms; reverse the sequence on return."],
    [P.LOCOMOTION, "jump-rope", "Hold handles by your sides and turn the rope from wrists.", "Make small controlled jumps with soft landings."],
    [P.STRETCH, "standing-hamstring-stretch", "Place one heel forward with the knee softly extended.", "Hinge forward to a comfortable stretch, hold and repeat on both sides."],
    [P.STRETCH, "hip-flexor-stretch", "Kneel with one foot forward and brace your abdomen.", "Shift hips slightly forward, hold comfortably and change sides."],
    [P.STRETCH, "wall-calf-stretch", "Place hands on a wall and step one leg back.", "Keep back heel down while leaning forward gently."],
    [P.ROTATION, "thoracic-rotation", "Start on hands and knees with one hand behind your head.", "Rotate upper back gently upward and return; repeat on both sides."],
    [P.STRETCH, "cat-cow", "Start on hands and knees with wrists under shoulders.", "Alternate gently between rounding and extending your spine."],
    [P.STRETCH, "shoulder-wall-slide", "Stand with back near a wall and arms bent.", "Slide arms upward within a comfortable range, then return."],
    [P.ROTATION, "hip-90-90-switch", "Sit with both knees bent and feet planted apart.", "Rotate knees from side to side in a controlled range."],
    [P.STRETCH, "doorway-chest-stretch", "Rest your forearm against a doorframe.", "Step forward gently until a comfortable chest stretch, then change sides."]
];

const perSide = new Set("single-arm-dumbbell-row concentration-curl dumbbell-preacher-curl cable-lateral-raise standing-leg-curl cable-glute-kickback bulgarian-split-squat walking-lunges reverse-lunges assisted-pistol-squat side-plank pallof-press bird-dog dead-bug kettlebell-press bodyweight-reverse-lunge step-ups single-leg-calf-raise standing-hamstring-stretch hip-flexor-stretch wall-calf-stretch thoracic-rotation doorway-chest-stretch".split(" "));
const advanced = new Set("wall-handstand tuck-l-sit assisted-pistol-squat conventional-deadlift kettlebell-swing".split(" "));
const intermediate = new Set("barbell-squat barbell-bench-press decline-bench-press incline-barbell-press barbell-overhead-press barbell-row romanian-deadlift dumbbell-romanian-deadlift pull-ups chin-ups parallel-bar-dips pike-push-ups diamond-push-ups hanging-leg-raise hanging-knee-raise bulgarian-split-squat barbell-hip-thrust inverted-row jump-rope".split(" "));

const bySlug = new Map<string, { movementPattern: P; instructions: string[] }>();
for (const [movementPattern, slugs, first, second] of groups) {
    for (const slug of slugs.split(" ")) {
        if (bySlug.has(slug)) throw new Error(`Duplicate movement metadata: ${slug}`);
        bySlug.set(slug, { movementPattern, instructions: [first, second] });
    }
}

export function exerciseMetadata(exercise: Pick<IExercise, "slug" | "exerciseType">): Metadata {
    const movement = bySlug.get(exercise.slug);
    if (!movement) throw new Error(`Missing movement metadata: ${exercise.slug}`);
    const category = exercise.exerciseType === T.CARDIO ? C.CARDIO : exercise.exerciseType === T.MOBILITY ? C.MOBILITY :
        exercise.exerciseType === T.CALISTHENICS ? C.CALISTHENICS : C.STRENGTH;
    return { ...movement, category, difficulty: advanced.has(exercise.slug) ? D.ADVANCED :
        intermediate.has(exercise.slug) ? D.INTERMEDIATE : D.BEGINNER, perSide: perSide.has(exercise.slug), isActive: true };
}
