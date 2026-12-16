import React, {useState} from "react";
import {tradeGroups} from "./trade-specialties";

const otherSpecialties = ["هندسة", "مواد بناء", "تطوير عقاري", "تشطيبات"];
const knownSpecialties = new Set([
  ...tradeGroups.flatMap(group => group.specialties),
  ...otherSpecialties,
]);
const CUSTOM_SPECIALTY = "__custom_specialty__";

export function DirectorySpecialtyOptions({includeWholeGroup = true}) {
  return (
    <>
      {tradeGroups.map(group => (
        <optgroup key={group.id} label={group.label}>
          {includeWholeGroup && <option value={group.label}>كل تخصصات {group.label}</option>}
          {group.specialties.map(label => <option key={label} value={label}>{label}</option>)}
        </optgroup>
      ))}
      <optgroup label="خدمات أخرى في الدليل">
        {otherSpecialties.map(label => <option key={label} value={label}>{label}</option>)}
      </optgroup>
    </>
  );
}

export function RegistrationSpecialty({value, onChange, darkMode}) {
  const [editingCustom, setEditingCustom] = useState(false);
  const isCustom = editingCustom || Boolean(value && !knownSpecialties.has(value));

  function chooseSpecialty(event) {
    const selection = event.target.value;
    setEditingCustom(selection === CUSTOM_SPECIALTY);
    onChange(selection === CUSTOM_SPECIALTY ? "" : selection);
  }

  return (
    <>
      <select aria-label="اختيار التخصص" className={`select${darkMode?" select-dark":""}`} value={isCustom ? CUSTOM_SPECIALTY : value || ""} onChange={chooseSpecialty}>
        <option value="">اختر تخصصك</option>
        <DirectorySpecialtyOptions includeWholeGroup={false}/>
        <option value={CUSTOM_SPECIALTY}>تخصص آخر</option>
      </select>
      {isCustom && <input aria-label="اكتب تخصصك" className={`input${darkMode?" input-dark":""}`} style={{marginTop:8}} placeholder="اكتب تخصصك" value={value || ""} onChange={event=>onChange(event.target.value)}/>}
    </>
  );
}
