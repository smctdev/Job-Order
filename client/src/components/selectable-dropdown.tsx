"use client";

import React, { Dispatch, SetStateAction, useId } from "react";
import {
  Combobox,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "./ui/combobox";

interface SelectableDropdownProps {
  options: string[];
  value?: string;
  onChange: Dispatch<SetStateAction<string>>;
  placeholder?: string;
  emptyMessage?: string;
  inputError?: string;
  isRequired?: boolean;
  id?: string;
  name?: string;
}

export function SelectableDropdown({
  options,
  value = "",
  onChange,
  placeholder = "Select option",
  emptyMessage = "No items found.",
  inputError,
  id,
  name,
}: SelectableDropdownProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const fieldName = name ?? fieldId;
  const anchor = useComboboxAnchor();

  const handleValueChange = (nextValue: unknown) => {
    if (typeof nextValue === "string") {
      onChange(nextValue);
    }
  };

  return (
    <div className="w-full flex flex-col">
      <Combobox
        autoHighlight
        items={options}
        onValueChange={handleValueChange}
        value={value}
      >
        <ComboboxChips
          ref={anchor}
          className={`w-full ${inputError ? "border-red-500" : "border-gray-300"} border rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 sm:text-sm`}
        >
          <ComboboxValue>
            <React.Fragment>
              <ComboboxChipsInput
                id={fieldId}
                name={fieldName}
                placeholder={placeholder}
                onChange={(e) => onChange(e.target.value)}
              />
            </React.Fragment>
          </ComboboxValue>
        </ComboboxChips>
        <ComboboxContent anchor={anchor} className="w-fit">
          <ComboboxEmpty>{emptyMessage}</ComboboxEmpty>
          <ComboboxList>
            {(item) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>

      {inputError && <p className="text-red-500 text-xs mt-1">{inputError}</p>}
    </div>
  );
}