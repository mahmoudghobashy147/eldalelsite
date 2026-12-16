import React from "react";
import {tradeGroups} from "./trade-specialties";
import "./trade-sections.css";
import SpecialtyIcon from "./SpecialtyIcon";
import banner from "./assets/trade-sections-banner.webp";

export default function TradeSections({onSelect,darkMode,children}) {
  return (
    <details className="trade-sections" dir="rtl" data-theme={darkMode?"dark":"light"}>
      <summary className="trade-entry" aria-label="الأقسام والتخصصات">
        <img src={banner} alt="الأقسام — تصفح التخصصات" width="1024" height="683" decoding="async" loading="lazy"/>
      </summary>
      <div className="trade-grid">
        {tradeGroups.map(group => (
          <details className="trade-group" key={group.id}>
            <summary><span className="trade-group-icon" aria-hidden="true"><SpecialtyIcon id={group.id} fallback={group.icon}/></span> {group.label}</summary>
            <div className="trade-links">
              <button type="button" onClick={()=>onSelect(group.label)}>عرض كل الصنايعية في القسم</button>
              {group.specialties.map(specialty => (
                <button type="button" key={specialty} onClick={()=>onSelect(specialty)}>{specialty}</button>
              ))}
            </div>
          </details>
        ))}
      </div>
      {children}
    </details>
  );
}
