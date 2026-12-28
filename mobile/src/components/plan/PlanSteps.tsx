import { useEffect, useState } from "react";
import { View } from "react-native";
import { currentPlace, locationAvailable } from "../../lib/location";
import { notice } from "../../lib/pop";
import { Text } from "../Text";
import { Group, Row } from "../List";
import { Chip } from "../Chip";
import { ChipRow, Segmented } from "../Segmented";
import { Field, StepHeading as FieldHeading } from "../Field";
import { createContext, useContext } from "react";
import { BudgetSlider } from "../BudgetSlider";
// The phone's own wheel where the build has SwiftUI, the drawn one where it does not.
import { TimeStrip } from "./TimeStrip";
import { CityMenu } from "./CityMenu";
import { DayStrip } from "./DayStrip";
import type { WellnessFloors } from "../../lib/data";
import { GUTTER, Spacing } from "../../theme";
import { aboutName, possessiveName, pronounForGender, pronounSet } from "../../lib/pronouns";
import {
  DAYTIME_START,
  DEFAULT_START_TIME,
  wantsDaylight,
  ALCOHOL_OPTIONS,
  DIET_OPTIONS,
  DURATIONS,
  CUISINE_OPTIONS,
  FOCUS_OPTIONS,
  FORMALITY_OPTIONS,
  OCCASION_EXTRA,
  OCCASIONS,
  PARTY_RULES,
  STOP_OPTIONS,
  DEFAULT_CITY,
  wellnessAllowed,
  WELLNESS_KINDS,
  RADIUS_OPTIONS,
  DEFAULT_RADIUS_KM,
  focusesOf,
  wellnessKindsOf,
  partySizeOptions,
  VIBES,
  cap,
  partyLabel,
  startTimeOptions,
  vibeBlurb,
  crewChoices,
  vibesFor,
  PLACE_SETTINGS,
  aboutQuestionsFor,
  INTEREST_OPTIONS,
  asksFocus,
  asksDressCode,
  MOVIE_GENRES,
  MOVIE_PRICE_GHS,
} from "../../lib/planConstants";
import { time12 } from "../../lib/format";
import { isDriving } from "../../lib/budget";
import type { StepId } from "../../lib/planConstants";
import type { SymbolViewProps } from "expo-symbols";
import type { Area, Gender, PlanFocus, PlanInputs } from "../../lib/types";

/** SF Symbols stay in the mobile layer; the shared constants are platform-free. */
const FOCUS_ICON: Record<PlanFocus, SymbolViewProps["name"]> = {
  everything: "sparkles",
  food: "fork.knife",
  drinks: "wineglass",
  activities: "figure.walk",
};

/** Icons live in the mobile layer; the shared constants stay platform-free. */
const FORMALITY_ICON: Record<string, SymbolViewProps["name"]> = {
  either: "wand.and.stars",
  casual: "tshirt",
  fancy: "sparkles",
};

/*
 * The pronoun, asked as the pronoun.
 *
 * This used to lead with the sentence, "Ama will love this", under the heading
 * "Which reads right?", on the theory that showing the sentence was a less
 * presumptuous way to ask. In practice it made a one-second question into a
 * puzzle: you had to read three near-identical sentences and work out what was
 * being asked before you could answer it. Naming the pronouns is both quicker
 * and no more presumptuous, and the sentence stays underneath as the reason
 * the question is being asked at all.
 */
const PRONOUN_CHOICES: {
  value: Gender;
  label: string;
  example: (name: string) => string;
}[] = [
  {
    value: "female",
    label: "She, her",
    example: (n) => `${n.trim() || "She"} will love this`,
  },
  {
    value: "male",
    label: "He, him",
    example: (n) => `${n.trim() || "He"} will love this`,
  },
  {
    value: "unspecified",
    label: "They, them",
    example: (n) => `${n.trim() || "They"} will love this`,
  },
];

export interface StepProps {
  /** Named, not numbered: the order changes per occasion pathway. */
  step: StepId;
  inputs: PlanInputs;
  areas: Area[];
  /** Kitchens the catalogue actually holds. Empty until they load. */
  cuisines?: { id: string; label: string }[];
  /** The cheapest spa treatment for one, or null when there is no spa to offer. */
  wellnessFloor?: number | null;
  /** The cheapest treatment of each kind; a kind that is absent is not offered. */
  wellnessFloors?: WellnessFloors | null;
  update: (patch: Partial<PlanInputs>) => void;
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <Text
      variant="footnote"
      tone="secondary"
      style={{ paddingHorizontal: GUTTER, marginTop: Spacing.three }}
    >
      {children}
    </Text>
  );
}

function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <Text
      variant="eyebrow"
      tone="secondary"
      uppercase
      style={{
        paddingHorizontal: GUTTER,
        marginTop: Spacing.five,
        marginBottom: Spacing.two,
      }}
    >
      {children}
    </Text>
  );
}

/**
 * Inside the redesigned questions (app/plan/new.tsx): the new screen draws the
 * title and the main control (the dial, the counter, the sun, the cards), so
 * this draws only what sits under them, the settings and the names.
 */
export const BareSteps = createContext(false);

function StepHeading(props: React.ComponentProps<typeof FieldHeading>) {
  return useContext(BareSteps) ? null : <FieldHeading {...props} />;
}

export function PlanSteps({
  step,
  inputs,
  areas,
  cuisines = [],
  wellnessFloor = null,
  wellnessFloors = null,
  update,
}: StepProps) {
  const bare = useContext(BareSteps);
  const solo = inputs.partySize <= 1;
  const pair = inputs.partySize === 2;
  const pronoun = pronounForGender(inputs.partner.gender);
  const ps = pronounSet(pronoun);
  const who = solo ? "you" : aboutName(inputs.partner.name, pronoun);
  const poss = solo ? "your" : possessiveName(inputs.partner.name, pronoun);
  /* "they love" but "she loves", and a group is always plural. */
  const verbS = pronoun === "they" || !pair ? "" : "s";
  const contraction = pronoun === "they" || !pair ? "re" : "s";

  if (step === "area") {
    /*
     * The city first, and only when there is a choice to make.
     *
     * Areas always carried a city and nothing read it, so Kumasi arrived as a
     * neighbourhood of Accra. The list below is only ever one city's areas,
     * and the picker only appears once a second city has somewhere live in
     * it, so an Accra-only catalogue looks exactly as it always did.
     */
    const cities = [...new Set(areas.map((a) => a.city || DEFAULT_CITY))].sort();
    const city = cities.includes(inputs.city || DEFAULT_CITY)
      ? inputs.city || DEFAULT_CITY
      : (cities[0] ?? DEFAULT_CITY);
    const inCity = areas.filter((a) => (a.city || DEFAULT_CITY) === city);

    return (
      <>
        <StepHeading
          title={`Which part of ${city}?`}
          subtitle="Pick up to two, or let us choose."
        />

        {cities.length > 1 ? (
          <CityMenu
            cities={cities}
            city={city}
            /*
              Every new plan starts with city set (to Accra), so having one
              says nothing. Somewhere picked in it does: until then the city
              is the default, and the one chosen last time can replace it.
            */
            chosen={inputs.areaIds.length > 0 || inputs.surpriseMe || Boolean(inputs.near)}
            onChange={(c) =>
              // A new city means none of the areas already picked still apply.
              update({ city: c, areaIds: [], areaNames: [] })
            }
          />
        ) : null}

        {/*
          Above the list, not below it. Somebody who does not mind where they
          go should not have to read twenty neighbourhoods to find that out.
        */}
        <Group>
          <Row
            icon="dice.fill"
            title="Surprise me"
            subtitle={`Anywhere in ${city}`}
            selected={inputs.surpriseMe}
            onPress={() =>
              update({ surpriseMe: !inputs.surpriseMe, areaIds: [], areaNames: [], near: undefined })
            }
          />
          {/*
            Around where they are, when this build can ask. Location is read
            once, here, on the tap, and goes into this plan only.
          */}
          {locationAvailable() ? (
            <Row
              icon="location.fill"
              title="Near me"
              subtitle={inputs.near ? "Planning around where you are" : "Places close to where you are now"}
              selected={Boolean(inputs.near)}
              onPress={async () => {
                if (inputs.near) return update({ near: undefined, areaNames: [] });
                const at = await currentPlace();
                if (at === "denied") {
                  notice("Location is off", "Turn on location for Duro in Settings to plan near you, or pick an area.");
                  return;
                }
                if (at === "unavailable") {
                  notice("Could not find you", "Pick an area instead, or try again in a moment.");
                  return;
                }
                update({ near: at, surpriseMe: false, areaIds: [], areaNames: ["near you"] });
              }}
            />
          ) : null}
        </Group>

        {/*
          How far past the areas to look. An area is an anchor, not a wall:
          the right place is often a few hundred metres over the boundary, and
          the picked areas still come first.
        */}
        {!inputs.surpriseMe && (inputs.areaIds.length > 0 || inputs.near) ? (
          <View style={{ paddingHorizontal: GUTTER, marginBottom: Spacing.three }}>
            <Text variant="footnote" tone="secondary" style={{ marginBottom: Spacing.two }}>
              {inputs.near ? "How far from you?" : "Also look nearby?"}
            </Text>
            <Segmented
              options={(inputs.near ? RADIUS_OPTIONS.filter((o) => o.km > 0) : RADIUS_OPTIONS).map((o) => ({
                value: String(o.km),
                label: o.label.replace("+ ", inputs.near ? "" : "+ "),
              }))}
              value={String(inputs.radiusKm ?? (inputs.near ? 5 : DEFAULT_RADIUS_KM))}
              onChange={(v: string) => update({ radiusKm: Number(v) })}
            />
          </View>
        ) : null}
        <Group>
          {inCity.map((a) => {
            const on = inputs.areaIds.includes(a.id);
            return (
              <Row
                key={a.id}
                title={a.name}
                selected={on}
                onPress={() => {
                  const ids = on
                    ? inputs.areaIds.filter((x) => x !== a.id)
                    // Four, not two. A bar crawl or a whole evening can
                    // reasonably cross the city, and capping at two quietly
                    // made those plans smaller than the budget allowed. Still
                    // capped, because an unbounded pick turns the taxi budget
                    // into the whole plan.
                    : [...inputs.areaIds, a.id].slice(-4);
                  update({
                    areaIds: ids,
                    areaNames: areas.filter((x) => ids.includes(x.id)).map((x) => x.name),
                    city,
                    surpriseMe: false,
                    near: undefined,
                  });
                }}
              />
            );
          })}
        </Group>

      </>
    );
  }

  if (step === "budget") {
    const driving = isDriving(inputs);
    // A zero budget is driving whether or not it was ticked, so the choice
    // is shown made rather than offered and then quietly overruled.
    const forced = inputs.budget <= 0;

    return (
      <>
        {/*
          What the figure covers belongs with the question, not under the
          slider. It sat below as "Includes transport.", far enough from
          anything it referred to that it read as a stray label.
        */}
        <StepHeading
          title="What is the budget?"
          subtitle={
            driving
              ? `Everything for ${partyLabel(inputs.partySize)}. You are driving, so none of it goes on fares.`
              : `Everything for ${partyLabel(inputs.partySize)}, food and rides included.`
          }
        />
        {bare ? null : <BudgetSlider value={inputs.budget} onChange={(budget) => update({ budget })} />}

        {/*
          Only the consequence, never a second way to reach it.

          There was a "Set my budget to zero" button here, sitting directly
          under the slider's own "Spending nothing" link, which does the same
          thing. Two controls for one answer reads as two different answers,
          and the reasonable question is what the difference is. There is none,
          so only the slider's link survives.
        */}
        {inputs.budget === 0 ? (
          <Note>Free places only, and we have assumed you are driving.</Note>
        ) : null}

        {/*
          The spa floor, said where the number is being chosen.

          The cheapest real treatment for everybody coming. Continue stays off
          below it, because a plan built on less could only book an add-on or
          find no spa at all, and neither is what was asked for.
        */}
        {inputs.wellness && wellnessFloor != null ? (
          <Note>
            {inputs.budget < Math.round(wellnessFloor * inputs.partySize)
              ? `A spa stop needs at least GHS ${Math.round(wellnessFloor * inputs.partySize)} for ${partyLabel(inputs.partySize)}. Raise the budget, or take the spa off on the previous screen.`
              : `Includes a spa stop. Treatments start at GHS ${Math.round(wellnessFloor)} a person.`}
          </Note>
        ) : null}

        {/*
          Asked here rather than on its own screen, because it is a question
          about the budget: it changes what the same number buys. Roughly a
          fifth of every plan used to go on getting between stops, and for
          somebody with a car that fifth was never going to be spent, it was
          simply absent from the table.
        */}
        <GroupLabel>Getting between places</GroupLabel>
        <Group
          footer={
            driving
              ? "No fares in the total, so all of it goes on food, drinks and things to do."
              : "We price a ride between each stop and keep it inside your budget."
          }
        >
          <Row
            title="We'll Uber or Bolt it"
            subtitle="Fares come out of the budget"
            selected={!driving}
            disabled={forced}
            onPress={() => update({ driving: false })}
          />
          <Row
            title="We're driving"
            subtitle="Spend the fare on the evening instead"
            selected={driving}
            disabled={forced}
            onPress={() => update({ driving: true })}
          />
        </Group>

        {/*
          Places we hold no menu for, at an estimate (PlanInputs.estimates).
          Off unless ticked, and said to be a guess on the plan itself; even
          ticked, the planner reaches for them only where they suit better.
          Not at zero, where only free places can come.
        */}
        {!forced ? (
          <Group footer="We price them from what similar places charge, and only pick them when they suit you better.">
            <Row
              icon="fork.knife"
              title="Include places without menus"
              subtitle="Prices are estimated"
              selected={Boolean(inputs.estimates)}
              onPress={() => update({ estimates: !inputs.estimates })}
            />
          </Group>
        ) : null}
      </>
    );
  }

  if (step === "when") {
    return (
      <>
        {/*
          The date, on its own.
          *
          * This screen used to carry the date, the start time, how long and
          * how many places: four pickers, of which the last three were pushed
          * into a strip too short to scroll without fighting it. The calendar
          * needs the room and the rest is a separate question.
        */}
        <StepHeading
          title="Which day?"
          subtitle="Pick one, or choose another date from the calendar."
        />
        {bare ? null : <DayStrip value={inputs.date} onChange={(date) => update({ date })} />}
      </>
    );
  }

  if (step === "timing") {
    return (
      <>
        <StepHeading
          title="What time, and how long?"
          subtitle="We fit each stop around this, travel between them included."
        />

        {bare ? null : (
          <>
            <GroupLabel>Start time</GroupLabel>
            <TimeStrip
              options={startTimeOptions().map((t) => ({ value: t, label: time12(t) }))}
              value={inputs.startTime}
              onChange={(startTime) => update({ startTime })}
            />
          </>
        )}

        <GroupLabel>How long are you out for?</GroupLabel>
        <ChipRow>
          {DURATIONS.map((d) => (
            <Chip key={d.hours} label={d.label} selected={inputs.hours === d.hours} onPress={() => update({ hours: d.hours })} />
          ))}
        </ChipRow>

      </>
    );
  }

  if (step === "stops") {
    return (
      <>
        {/*
          Asked, not inferred, and now on its own screen.

          Four hours is a long dinner for one person and four stops for
          another, and the clock used to decide that on their behalf. It was
          the third question on the timing step, under two wheels, which is
          where an answer goes to be scrolled past: somebody who missed it got
          the inference and never knew they had been asked.

          "Up to you" keeps that inference as an explicit choice, so the
          default still costs nobody a decision.
        */}
        <StepHeading
          title="How many places?"
          subtitle="Dinner and one more, or a proper crawl. We will fit them to the time you have."
        />
        <ChipRow>
          {STOP_OPTIONS.map((o) => (
            <Chip
              key={o.stops}
              label={o.label}
              selected={(inputs.stops ?? 0) === o.stops}
              onPress={() => update({ stops: o.stops || undefined })}
            />
          ))}
        </ChipRow>
      </>
    );
  }

  if (step === "shape") {
    return (
      <>
        <StepHeading
          title="What is the outing made of?"
          subtitle="Pick up to two, or leave it to us."
        />
        {/*
          Up to two, because "food and drinks" is the commonest evening there
          is and a single choice could not say it. "A bit of everything" stands
          alone: picking it clears the others, and picking any other clears
          it. A third pick replaces the oldest, so the row never refuses a tap.
          `focus` is kept as the first choice for anything that reads only one.
        */}
        {/*
          A night of events, back to back, and nothing between them
          (eventNight.ts). Asked here because it is an answer to what the
          outing is made of; on, the mix below is not asked, since there is
          no meal or bar slot for it to shape.
        */}
        {bare ? null : (
        <Group footer={inputs.eventNight ? "Films and classes are planned to their start time. Bands, parties and the like you can drop into while they are on." : undefined}>
          <Row
            icon="ticket"
            title="A night of events"
            subtitle="Shows, classes, films and parties, back to back. No dinner added."
            selected={Boolean(inputs.eventNight)}
            onPress={() => update({ eventNight: !inputs.eventNight })}
          />
        </Group>
        )}

        {!bare && asksFocus(inputs.occasion) && !inputs.eventNight ? (
        <Group>
          {FOCUS_OPTIONS.map((f) => {
            const chosen = focusesOf(inputs);
            const on = f.id === "everything" ? chosen.length === 0 : chosen.includes(f.id);
            return (
              <Row
                key={f.id}
                icon={FOCUS_ICON[f.id]}
                title={f.title}
                subtitle={f.sub}
                selected={on}
                onPress={() => {
                  if (f.id === "everything") return update({ focus: "everything", focuses: [] });
                  const next = on
                    ? chosen.filter((x) => x !== f.id)
                    : [...chosen, f.id].slice(-2);
                  update({ focuses: next, focus: next[0] ?? "everything" });
                }}
              />
            );
          })}
        </Group>
        ) : null}

        {/*
          A spa, on top of whatever the outing is made of.

          Only for one or two people and never for a family day or a meeting --
          see wellnessAllowed -- and only when a spa exists to book, so the row
          is absent rather than broken on a catalogue without one. The price is
          named here because it is the whole question: a treatment is rarely
          under a few hundred cedis, and somebody on a small budget should find
          that out now rather than at the end.
        */}
        {wellnessAllowed(inputs) && wellnessFloor != null ? (
          <Group>
            <Row
              icon="leaf"
              title="Add a spa or wellness stop"
              subtitle={`Treatments from ${Math.round(wellnessFloor)} cedis a person`}
              selected={Boolean(inputs.wellness)}
              onPress={() => update({ wellness: !inputs.wellness })}
            />
          </Group>
        ) : null}

        {/*
          Which treatment, asked the moment the spa is ticked.

          "Spa" meant a massage to almost everybody who chose it, and the
          planner was ordering whatever sat mid-price on the list, which at the
          nail-and-wax spa is a pedicure. Only kinds some spa actually offers
          are shown, each with its own starting price.
        */}
        {inputs.wellness && wellnessAllowed(inputs) && wellnessFloors ? (
          <>
            <GroupLabel>Which treatments? Pick any</GroupLabel>
            <ChipRow>
              {WELLNESS_KINDS.filter((k) => k.id === "any" || wellnessFloors[k.id] != null).map((k) => {
                const chosen = wellnessKindsOf(inputs);
                const on = k.id === "any" ? chosen.length === 0 : chosen.includes(k.id as never);
                return (
                  <Chip
                    key={k.id}
                    label={k.label}
                    selected={on}
                    onPress={() => {
                      if (k.id === "any") return update({ wellnessKinds: [], wellnessKind: "any" });
                      const next = on ? chosen.filter((x) => x !== k.id) : [...chosen, k.id as never];
                      update({ wellnessKinds: next, wellnessKind: next[0] ?? "any" });
                    }}
                  />
                );
              })}
            </ChipRow>
          </>
        ) : null}

        {/*
          A film in the evening, at Silverbird. Accra only, where the cinemas
          are. The price is named here for the same reason as the spa's: it
          is most of the question. Genres are asked the moment it is ticked;
          none chosen is any film. Not asked when they came from a film's own
          page: that film is named above every question (FilmStrip).
        */}
        {(inputs.city ?? DEFAULT_CITY) === DEFAULT_CITY && inputs.occasion !== "business_meeting" && !inputs.film ? (
          <Group>
            <Row
              icon="film"
              title="Catch a movie"
              subtitle={`At Silverbird, about ${MOVIE_PRICE_GHS} cedis a person with snacks`}
              selected={Boolean(inputs.movie)}
              onPress={() => update({ movie: !inputs.movie })}
            />
          </Group>
        ) : null}
        {inputs.movie && !inputs.film ? (
          <>
            <GroupLabel>What kind of film? Pick any</GroupLabel>
            <ChipRow>
              <Chip label="Any" selected={!inputs.movieGenres?.length} onPress={() => update({ movieGenres: [] })} />
              {MOVIE_GENRES.map((g) => {
                const chosen = inputs.movieGenres ?? [];
                const on = chosen.includes(g);
                return (
                  <Chip
                    key={g}
                    label={g}
                    selected={on}
                    onPress={() => update({ movieGenres: on ? chosen.filter((x) => x !== g) : [...chosen, g] })}
                  />
                );
              })}
            </ChipRow>
          </>
        ) : null}

        {/*
          Only when the evening involves eating. Asking someone who picked
          "just drinks" whether they want local or continental food is a
          question with no consequence, and a flow that asks those teaches
          people to stop reading it.
        */}
        {/* A meeting over coffee or a drink orders no meal, so it is not asked about one. */}
        {(focusesOf(inputs).length === 0 || focusesOf(inputs).includes("food")) &&
        (inputs.occasion !== "business_meeting" || inputs.occasionDetail?.setting === "restaurant") ? (
          <>
            <GroupLabel>What kind of food?</GroupLabel>
            <Group>
              {CUISINE_OPTIONS.map((f) => (
                <Row
                  key={f.id}
                  title={f.title}
                  subtitle={f.sub}
                  selected={inputs.cuisine === f.id}
                  onPress={() => update({ cuisine: f.id })}
                />
              ))}
            </Group>

            {/*
              The specific answer, under the coarse one rather than instead of
              it. Most people can say "local or continental" and stop; the
              person who wants Korean has been unable to say so at all, and it
              is the most useful thing they could have told us -- it decides
              which venues rank and which half of a mixed menu gets ordered
              from. Optional, and skipping it means no preference rather than
              no opinion.

              Drawn from the catalogue, so nothing is offered that nothing
              serves.
            */}
            {cuisines.length ? (
              <>
                <GroupLabel>Anything particular?</GroupLabel>
                <ChipRow>
                  {cuisines.map((c) => {
                    const on = (inputs.cuisines ?? []).includes(c.id);
                    return (
                      <Chip
                        key={c.id}
                        label={c.label}
                        selected={on}
                        onPress={() => {
                          const cur = inputs.cuisines ?? [];
                          update({
                            cuisines: on ? cur.filter((x) => x !== c.id) : [...cur, c.id],
                          });
                        }}
                      />
                    );
                  })}
                </ChipRow>
              </>
            ) : null}
          </>
        ) : null}

        {/*
          What they do not eat, whenever the plan has food in it: a filter on
          every menu, so a vegetarian is never handed a chicken plate.
        */}
        {!(focusesOf(inputs).length === 1 && focusesOf(inputs)[0] === "activities") ? (
          <>
            <GroupLabel>Anything you don't eat?</GroupLabel>
            <ChipRow>
              {DIET_OPTIONS.map((d) => {
                const on = (inputs.diet ?? []).includes(d.id);
                return (
                  <Chip
                    key={d.id}
                    label={d.label}
                    selected={on}
                    onPress={() => {
                      const cur = inputs.diet ?? [];
                      update({ diet: on ? cur.filter((x) => x !== d.id) : [...cur, d.id] });
                    }}
                  />
                );
              })}
            </ChipRow>
          </>
        ) : null}

        {/*
          Only when there is drinking to be done. A "things to do" afternoon
          orders no drinks, so asking would be a question with no consequence,
          and a flow that asks those teaches people to stop reading it.
        */}
        {!(focusesOf(inputs).length === 1 && focusesOf(inputs)[0] === "activities") ? (
          <>
            <GroupLabel>Alcohol?</GroupLabel>
            <Group>
              {ALCOHOL_OPTIONS.map((a) => (
                <Row
                  key={a.id}
                  title={a.title}
                  subtitle={a.sub}
                  selected={(inputs.alcohol ?? "either") === a.id}
                  onPress={() => update({ alcohol: a.id })}
                />
              ))}
            </Group>
          </>
        ) : null}

        {asksDressCode(inputs.occasion) ? (
        <>
        <GroupLabel>Dress code</GroupLabel>
        {/*
          Cards rather than a segmented control. Every other choice in this
          flow is a row with a subtitle explaining what it does, and one bare
          three-way toggle in the middle of them read like a settings screen
          that had wandered in.
        */}
        <Group>
          {FORMALITY_OPTIONS.map((f) => (
            <Row
              key={f.id}
              icon={FORMALITY_ICON[f.id]}
              title={f.title}
              subtitle={f.sub}
              selected={inputs.formality === f.id}
              onPress={() => update({ formality: f.id })}
            />
          ))}
        </Group>
        </>
        ) : null}

      </>
    );
  }

  if (step === "vibe") {
    return (
      <>
        <StepHeading title="What should it feel like?" subtitle="Pick up to three, or skip it and we will choose." />
        {bare ? null : (
        <ChipRow>
          {vibesFor(inputs.occasion, inputs.partySize).map((v) => {
            const val = v.toLowerCase();
            const on = inputs.vibes.includes(val);
            return (
              <Chip
                key={v}
                label={v}
                selected={on}
                onPress={() => {
                  const vibes = on
                    ? inputs.vibes.filter((x) => x !== val)
                    : [...inputs.vibes, val].slice(-3);

                  /*
                   * A picnic at half five is most of an hour of daylight. The
                   * vibe is now asked before the clock, so the default can
                   * follow it, but only while it is still the default:
                   * somebody who has already chosen a time has answered, and
                   * moving it under them would be the app overruling them.
                   */
                  const daylight =
                    wantsDaylight(vibes) && inputs.startTime === DEFAULT_START_TIME;

                  update({ vibes, ...(daylight ? { startTime: DAYTIME_START } : {}) });
                }}
              />
            );
          })}
        </ChipRow>
        )}
        {inputs.vibes.length > 0 ? <Note>{vibeBlurb(inputs.vibes)}</Note> : null}

        {/*
          The setting, here beside the feel rather than on the "about them"
          step, where it repeated three of these vibes in other words.
        */}
        <GroupLabel>Any setting in mind?</GroupLabel>
        <ChipRow>
          {PLACE_SETTINGS.map((p) => {
            const chosen = inputs.partner.place.split(",").map((x) => x.trim()).filter((x) => PLACE_SETTINGS.includes(x));
            const on = chosen.includes(p);
            return (
              <Chip
                key={p}
                label={p === "Cosy corners" ? "Cosy corner" : p.replace(/s$/, "")}
                selected={on}
                onPress={() =>
                  update({
                    partner: {
                      ...inputs.partner,
                      place: (on ? chosen.filter((x) => x !== p) : [...chosen, p]).join(", "),
                    },
                  })
                }
              />
            );
          })}
        </ChipRow>
      </>
    );
  }

  if (step === "occasion") {
    if (bare) return null;
    return (
      <>
        <StepHeading title="What is the occasion?" />
        <Group>
          {OCCASIONS.map((o) => (
            <Row
              key={o.id}
              title={o.title}
              subtitle={o.sub}
              selected={inputs.occasion === o.id}
              onPress={() => update({ occasion: o.id })}
            />
          ))}
        </Group>
      </>
    );
  }

  if (step === "party") {
    const rule = PARTY_RULES[inputs.occasion];
    return (
      <>
        <StepHeading
          title={rule.fixed ? "Who is coming?" : "How many of you?"}
          subtitle={rule.fixed ? undefined : (rule.note ?? undefined)}
        />

        {bare ? null : rule.fixed ? (
          /* Not a choice. Offering a wheel here would invite an answer that
             makes the rest of the plan incoherent. */
          <View style={{ alignItems: "center", paddingHorizontal: GUTTER }}>
            <Text variant="display">{rule.fixed}</Text>
            <Text variant="body" tone="secondary" center style={{ marginTop: Spacing.two }}>
              {rule.note}
            </Text>
          </View>
        ) : (
          <ChipRow>
            {partySizeOptions(inputs.occasion).map((n) => (
              <Chip
                key={n}
                label={n === 1 ? "Just me" : `${n} people`}
                selected={inputs.partySize === n}
                onPress={() =>
                  update({
                    partySize: n,
                    // Drop names that no longer have a seat.
                    companions: inputs.companions.slice(0, Math.max(0, n - 1)),
                  })
                }
              />
            ))}
          </ChipRow>
        )}

        {pair ? (
          <>
          <View style={{ paddingHorizontal: GUTTER, marginTop: Spacing.five }}>
            <Field
              label="Their name (optional)"
              placeholder="e.g. Ama, Kofi"
              value={inputs.partner.name}
              maxLength={60}
              onChangeText={(name) => update({ partner: { ...inputs.partner, name } })}
            />
          </View>

          <GroupLabel>She, he or they?</GroupLabel>
          <Group footer="Only used to write your plan. Skip it and we stay neutral.">
            {PRONOUN_CHOICES.map((choice) => (
              <Row
                key={choice.value}
                title={choice.label}
                subtitle={choice.example(inputs.partner.name)}
                selected={inputs.partner.gender === choice.value}
                onPress={() =>
                  update({ partner: { ...inputs.partner, gender: choice.value } })
                }
              />
            ))}
          </Group>
          </>
        ) : null}

        {inputs.partySize > 2 ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: Spacing.five }}>
            <CompanionsField
              names={inputs.companions}
              max={inputs.partySize - 1}
              onChange={(companions) => update({ companions })}
            />
            <Text variant="footnote" tone="secondary">
              Only used so the plan reads like it was written for your group.
            </Text>
          </View>
        ) : null}

        {/*
          Who is going, for the nights only some people can come to. Asked of
          every group but a meeting, skippable, and mixed unless answered, so
          a ladies-only brunch is only ever planned for somebody who said the
          whole group is ladies.
        */}
        {inputs.occasion !== "business_meeting" ? (
          <>
            <GroupLabel>{solo ? "Ladies-only spots too?" : "Who's going?"}</GroupLabel>
            <Group footer="Some nights are for ladies only, or men only. We only plan one when everyone going can get in. Skip this and it stays mixed.">
              {crewChoices(solo).map((choice) => (
                <Row
                  key={choice.value}
                  title={choice.label}
                  selected={(inputs.crew ?? "mixed") === choice.value}
                  onPress={() => update({ crew: choice.value })}
                />
              ))}
            </Group>
          </>
        ) : null}

        {solo ? (
          <Note>
            A day to yourself. We keep to places that are good on your own, counter
            seats, somewhere comfortable to just be.
          </Note>
        ) : null}
      </>
    );
  }

  if (step === "extra") {
    const extra = OCCASION_EXTRA[inputs.occasion];
    if (!extra) return null;
    return (
      <>
        <StepHeading title={extra.title} subtitle={extra.subtitle} />
        <View style={{ paddingHorizontal: GUTTER }}>
          {extra.fields.map((f) =>
            /*
             * A row of options where the question has a fixed set of answers.
             *
             * The kind of place a meeting wants is one of three things, and
             * the planner matches on the value rather than on prose, so this
             * cannot be a box to type in. Falling back to the first option
             * means somebody who taps straight past still gets a cafe.
             */
            f.choices ? (
              <View key={f.key} style={{ marginBottom: Spacing.four }}>
                <Text variant="footnote" tone="secondary" style={{ marginBottom: Spacing.two }}>
                  {f.label}
                </Text>
                <Group>
                  {f.choices.map((choice) => (
                    <Row
                      key={choice.value}
                      title={choice.label}
                      subtitle={choice.sub}
                      selected={
                        (inputs.occasionDetail[f.key] ?? f.choices![0].value) === choice.value
                      }
                      onPress={() =>
                        update({
                          occasionDetail: { ...inputs.occasionDetail, [f.key]: choice.value },
                        })
                      }
                    />
                  ))}
                </Group>
              </View>
            ) : (
              <Field
                key={f.key}
                label={f.label}
                placeholder={f.placeholder}
                multiline={f.multiline}
                value={inputs.occasionDetail[f.key] ?? ""}
                onChangeText={(v) =>
                  update({ occasionDetail: { ...inputs.occasionDetail, [f.key]: v } })
                }
              />
            )
          )}
        </View>
      </>
    );
  }

  return (
    <>
      <StepHeading
        title={
          inputs.occasion === "family_day"
            ? "Anything to steer clear of?"
            : solo
              ? "Now, tell us about you."
              : `Now, tell us about ${who}.`
        }
        subtitle="All optional."
      />
      {/*
        Taps, with typing as the fallback.

        These were four free-text boxes and almost nobody filled them in:
        typing on a phone mid-flow is work, and an empty box asks you to
        invent an answer. Choices are one tap each. Whatever is picked is
        stored as the same comma-separated words the boxes held, so the plan
        description reads them exactly as before, and "Something else" still
        takes anything the choices do not cover.
      */}
      {/*
        Only what no other step asks. Food is the cuisine chips on the next
        screen and the kind of place is beside the vibes, so neither is asked
        here a second time in other words.
      */}
      {aboutQuestionsFor(inputs.occasion).includes("interests") ? (
        <ChoiceField
          label={solo ? "Things you are into" : `Things ${ps.they}${"’"}${contraction} into`}
          options={INTEREST_OPTIONS}
          value={inputs.partner.interests}
          onChange={(interests) => update({ partner: { ...inputs.partner, interests } })}
        />
      ) : null}
      <ChoiceField
        label="Anything to avoid?"
        options={["Loud music", "Spicy food", "Crowds", "Long walks", "Smoke"]}
        value={inputs.partner.avoid}
        onChange={(avoid) => update({ partner: { ...inputs.partner, avoid } })}
        otherPlaceholder="Allergies, anything else"
      />

    </>
  );
}

/**
 * Who else is coming.
 *
 * The comma has to live in local state. This was a controlled field whose
 * value was the parsed names joined back together, so the moment you typed a
 * comma it was split on, trimmed, and dropped by filter(Boolean) before the
 * value was rebuilt without it. The character could never survive its own
 * round trip, and the field looked broken because it was.
 *
 * The text is what you typed; the parsed names go up on every keystroke, so
 * nothing is lost if the step is left without blurring.
 */
function CompanionsField({
  names,
  max,
  onChange,
}: {
  names: string[];
  max: number;
  onChange: (names: string[]) => void;
}) {
  const [text, setText] = useState(names.join(", "));

  /*
   * Re-sync only when the parsed result no longer matches what is typed, which
   * happens when the party size shrinks and trims the list from underneath.
   * Without the guard this would fight the cursor on every keystroke.
   */
  useEffect(() => {
    const typed = parseNames(text, max);
    if (typed.join("|") !== names.join("|")) setText(names.join(", "));
    // Deliberately keyed on the parsed names only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names.join("|"), max]);

  return (
    <Field
      label="Who else is coming? (optional)"
      placeholder="Ama, Kofi, Yaw"
      value={text}
      onChangeText={(next) => {
        setText(next);
        onChange(parseNames(next, max));
      }}
    />
  );
}

function parseNames(text: string, max: number): string[] {
  return text
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean)
    .slice(0, Math.max(0, max));
}

/**
 * A row of choices with a "Something else" box under it, stored as one
 * comma-separated string so it slots into the fields that used to be typed.
 *
 * Parsing is by exact option name: a part that matches an option lights its
 * chip, anything else is what was typed. Order is kept as chosen.
 */
function ChoiceField({
  label,
  options,
  value,
  onChange,
  otherPlaceholder = "Something else",
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  otherPlaceholder?: string;
}) {
  const parts = value
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const picked = parts.filter((p) => options.includes(p));
  const other = parts.filter((p) => !options.includes(p)).join(", ");
  const write = (chips: string[], text: string) =>
    onChange([...chips, ...(text.trim() ? [text.trim()] : [])].join(", "));

  return (
    <>
      <GroupLabel>{label}</GroupLabel>
      <ChipRow>
        {options.map((o) => {
          const on = picked.includes(o);
          return (
            <Chip
              key={o}
              label={o}
              selected={on}
              onPress={() => write(on ? picked.filter((x) => x !== o) : [...picked, o], other)}
            />
          );
        })}
      </ChipRow>
      {/* Clear of the last row of chips, which it was touching (owner, 2 Nov 2026). */}
      <View style={{ paddingHorizontal: GUTTER, marginTop: Spacing.three }}>
        <Field
          label=""
          placeholder={otherPlaceholder}
          value={other}
          maxLength={120}
          onChangeText={(t) => write(picked, t)}
        />
      </View>
    </>
  );
}
