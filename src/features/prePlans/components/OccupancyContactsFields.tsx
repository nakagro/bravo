import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PRE_PLAN_MAX_CONTACTS_PER_GROUP,
  PRE_PLAN_MAX_OCCUPANT_TYPES,
} from "../../../../convex/lib/prePlanValidators";
import { OCCUPANT_LABEL_PRESETS } from "../constants";
import type {
  PrePlanContactPerson,
  PrePlanContacts,
  PrePlanOccupancy,
  PrePlanOccupant,
} from "../types";
import { CONTACT_GROUPS, contactPeopleKey } from "../utils/occupancyContacts";

const fieldClass = "min-h-11 text-sm sm:min-h-9";
const rowGrid =
  "grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_2.5rem] items-center gap-2";

function RemoveButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 min-w-10 items-center justify-center text-muted-foreground hover:text-destructive"
      aria-label={label}
    >
      <X className="h-4 w-4" />
    </button>
  );
}

function AddButton({
  children,
  disabled,
  onClick,
}: {
  children: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="min-h-10 gap-1 text-xs sm:min-h-8"
      disabled={disabled}
      onClick={onClick}
    >
      <Plus className="h-3.5 w-3.5" />
      {children}
    </Button>
  );
}

/** Staff is always listed; any other occupant types (Customers, Students...) are added as rows. */
export function OccupancyFields({
  value,
  onChange,
}: {
  value: PrePlanOccupancy;
  onChange: (next: PrePlanOccupancy) => void;
}) {
  const others = value.others ?? [];
  const setOthers = (next: PrePlanOccupant[]) =>
    onChange({ ...value, others: next });
  const updateOther = (idx: number, patch: Partial<PrePlanOccupant>) =>
    setOthers(others.map((o, i) => (i === idx ? { ...o, ...patch } : o)));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Occupancy</Label>
        <AddButton
          disabled={others.length >= PRE_PLAN_MAX_OCCUPANT_TYPES}
          onClick={() => setOthers([...others, { label: "", bh: "", ah: "" }])}
        >
          Add Occupant Type
        </AddButton>
      </div>

      <div
        className={`${rowGrid} text-xs font-medium text-muted-foreground`}
        aria-hidden
      >
        <span>Who</span>
        <span>Business hours</span>
        <span>After hours</span>
        <span />
      </div>

      <div className={rowGrid}>
        <span className="text-sm font-medium">Staff</span>
        <Input
          className={fieldClass}
          aria-label="Staff, business hours"
          value={value.staffBh}
          onChange={(e) => onChange({ ...value, staffBh: e.target.value })}
        />
        <Input
          className={fieldClass}
          aria-label="Staff, after hours"
          value={value.staffAh}
          onChange={(e) => onChange({ ...value, staffAh: e.target.value })}
        />
        <span />
      </div>

      {others.map((occupant, idx) => {
        const name = occupant.label.trim() || `Occupant type ${idx + 1}`;
        return (
          <div key={idx} className={rowGrid}>
            <Input
              className={fieldClass}
              list="preplan-occ-labels"
              placeholder="e.g. Customers"
              aria-label={`Occupant type ${idx + 1}`}
              autoFocus={!occupant.label && !occupant.bh && !occupant.ah}
              value={occupant.label}
              onChange={(e) => updateOther(idx, { label: e.target.value })}
            />
            <Input
              className={fieldClass}
              aria-label={`${name}, business hours`}
              value={occupant.bh}
              onChange={(e) => updateOther(idx, { bh: e.target.value })}
            />
            <Input
              className={fieldClass}
              aria-label={`${name}, after hours`}
              value={occupant.ah}
              onChange={(e) => updateOther(idx, { ah: e.target.value })}
            />
            <RemoveButton
              label={`Remove ${name}`}
              onClick={() => setOthers(others.filter((_, i) => i !== idx))}
            />
          </div>
        );
      })}

      <datalist id="preplan-occ-labels">
        {OCCUPANT_LABEL_PRESETS.map((lbl) => (
          <option key={lbl} value={lbl} />
        ))}
      </datalist>
    </div>
  );
}

function ContactGroupFields({
  label,
  people,
  onChange,
}: {
  label: string;
  people: PrePlanContactPerson[];
  onChange: (next: PrePlanContactPerson[]) => void;
}) {
  // An empty group still shows one blank row to type into; blank rows are dropped on save.
  const rows = people.length > 0 ? people : [{ name: "", phone: "" }];
  const update = (idx: number, patch: Partial<PrePlanContactPerson>) =>
    onChange(rows.map((p, i) => (i === idx ? { ...p, ...patch } : p)));

  return (
    <div className="space-y-3 sm:space-y-2">
      <div className="flex items-center justify-between">
        <Label>{label}</Label>
        <AddButton
          disabled={people.length >= PRE_PLAN_MAX_CONTACTS_PER_GROUP}
          onClick={() => onChange([...rows, { name: "", phone: "" }])}
        >
          Add Contact
        </AddButton>
      </div>
      {rows.map((person, idx) => {
        const who = person.name.trim() || `${label} contact ${idx + 1}`;
        return (
          <div
            key={idx}
            className="grid grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-2"
          >
            {/* Stacked on phones so a full name and number both fit */}
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <Input
                className={fieldClass}
                placeholder="Name or role"
                aria-label={`${label} contact ${idx + 1} name`}
                autoComplete="off"
                value={person.name}
                onChange={(e) => update(idx, { name: e.target.value })}
              />
              <Input
                className={`${fieldClass} tabular-nums`}
                type="tel"
                inputMode="tel"
                placeholder="Number"
                aria-label={`${who} number`}
                autoComplete="off"
                value={person.phone}
                onChange={(e) => update(idx, { phone: e.target.value })}
              />
            </div>
            {people.length > 0 ? (
              <RemoveButton
                label={`Remove ${who}`}
                onClick={() => onChange(people.filter((_, i) => i !== idx))}
              />
            ) : (
              <span />
            )}
          </div>
        );
      })}
    </div>
  );
}

/** One name field and one number field per person, grouped by when to call them. */
export function ContactsFields({
  value,
  onChange,
}: {
  value: PrePlanContacts;
  onChange: (next: PrePlanContacts) => void;
}) {
  return (
    <div className="space-y-5">
      {CONTACT_GROUPS.map(({ key, label }) => {
        const peopleKey = contactPeopleKey(key);
        return (
          <ContactGroupFields
            key={key}
            label={label}
            people={value[peopleKey] ?? []}
            onChange={(next) => onChange({ ...value, [peopleKey]: next })}
          />
        );
      })}
    </div>
  );
}
