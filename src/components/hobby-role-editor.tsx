"use client";

import { useActionState, useMemo, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries/types";
import { matchesSearchText } from "@/lib/search";
import { updateHobbyRoles, type HobbyRoleUpdateState } from "@/app/[locale]/id/actions";
import { SubmitButton } from "@/components/submit-button";

export interface HobbyRoleOption {
  code: string;
  label: string;
  searchTerms?: string[];
}

export function HobbyRoleEditor({
  dictionary,
  initialHobbies,
  options,
}: {
  dictionary: Dictionary;
  initialHobbies: string[];
  options: HobbyRoleOption[];
}) {
  const [selectedHobbies, setSelectedHobbies] = useState(initialHobbies);
  const [search, setSearch] = useState("");
  const [state, formAction, pending] = useActionState<HobbyRoleUpdateState, FormData>(
    updateHobbyRoles,
    { status: "idle", selectedHobbies: initialHobbies },
  );
  const labelByCode = useMemo(
    () => new Map(options.map((option) => [option.code, option.label])),
    [options],
  );
  const filteredOptions = useMemo(
    () => options.filter((option) =>
      matchesSearchText(search, option.searchTerms?.length ? option.searchTerms : [option.label])),
    [options, search],
  );
  const selectedLabels = selectedHobbies
    .map((code) => labelByCode.get(code))
    .filter((label): label is string => Boolean(label));
  const summaryLabels = selectedLabels.slice(0, 2).join(", ");
  const remainingSelected = selectedLabels.length - Math.min(selectedLabels.length, 2);
  const stateMatchesSelection = state.selectedHobbies.length === selectedHobbies.length
    && state.selectedHobbies.every((code) => selectedHobbies.includes(code));

  const statusMessage = !stateMatchesSelection
    ? ""
    : state.status === "success"
    ? dictionary.roles.hobbySaveSuccess
    : state.error === "invalid"
      ? dictionary.roles.hobbySaveInvalid
      : state.error === "unauthorized"
        ? dictionary.roles.hobbySaveUnauthorized
        : state.error === "configuration"
          ? dictionary.roles.hobbySaveConfiguration
          : state.error === "forbidden"
            ? dictionary.roles.hobbySaveForbidden
            : state.error === "not_found"
              ? dictionary.roles.hobbySaveNotFound
              : state.status === "error"
                ? dictionary.roles.hobbySaveFailure
                : "";

  return (
    <form id="hobby-role-form" action={formAction} className="space-y-4">
      {selectedHobbies.map((code) => (
        <input key={code} type="hidden" name="hobbies" value={code} />
      ))}
      <div className="space-y-2">
        <h3 className="text-base font-medium">{dictionary.roles.hobbyEditHeading}</h3>
        <p className="text-sm text-muted">{dictionary.roles.hobbyEditDescription}</p>
        <details className="group relative">
          <summary
            aria-label={`${dictionary.roles.hobbyDropdownLabel}: ${selectedLabels.join(", ") || dictionary.roles.none}, ${selectedHobbies.length} ${dictionary.roles.hobbySelectionCount}`}
            className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg border border-line bg-surface px-3 py-2 transition-colors hover:border-accent [&::-webkit-details-marker]:hidden"
          >
            <span className="min-w-0 truncate">
              {summaryLabels || <span className="text-muted">{dictionary.roles.hobbyDropdownLabel}</span>}
              {remainingSelected > 0 && <span className="text-muted"> +{remainingSelected}</span>}
            </span>
            <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
              <span aria-live="polite">{selectedHobbies.length} {dictionary.roles.hobbySelectionCount}</span>
              <span aria-hidden="true" className="transition-transform group-open:rotate-180">⌄</span>
            </span>
          </summary>
          <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-line bg-surface shadow-xl">
            <label className="sticky top-0 block border-b border-line bg-surface p-2">
              <span className="sr-only">{dictionary.roles.hobbySearchPlaceholder}</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
                placeholder={dictionary.roles.hobbySearchPlaceholder}
                className="min-h-10 w-full rounded-md border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted"
              />
            </label>
            <fieldset disabled={pending} className="max-h-56 overflow-y-auto p-2">
              <legend className="sr-only">{dictionary.roles.hobbyHeading}</legend>
              {filteredOptions.length > 0 ? (
                <div className="space-y-1">
                  {filteredOptions.map(({ code, label }) => {
                    const checked = selectedHobbies.includes(code);
                    return (
                      <label key={code} className={`flex min-h-10 items-center gap-3 rounded-md px-2 py-1 hover:bg-notice ${pending ? "cursor-not-allowed" : "cursor-pointer"}`}>
                        <input
                          type="checkbox"
                          value={code}
                          checked={checked}
                          disabled={pending}
                          onChange={(event) => {
                            const isChecked = event.currentTarget.checked;
                            setSelectedHobbies((current) => isChecked
                              ? current.includes(code) ? current : [...current, code]
                              : current.filter((selected) => selected !== code));
                          }}
                          className="size-4 shrink-0 accent-accent disabled:cursor-not-allowed"
                        />
                        <span className="text-sm">{label}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="px-2 py-3 text-sm text-muted">{dictionary.roles.hobbyNoResults}</p>
              )}
            </fieldset>
          </div>
        </details>
      </div>
      {statusMessage && (
        <p role="status" className={state.status === "success" ? "text-success" : "text-warning"}>
          {statusMessage}
        </p>
      )}
      <SubmitButton
        primary
        pending={pending}
        pendingLabel={dictionary.roles.hobbySavePending}
      >
        {dictionary.roles.hobbySave}
      </SubmitButton>
    </form>
  );
}
