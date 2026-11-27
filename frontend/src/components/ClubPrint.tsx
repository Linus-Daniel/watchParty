'use client';

import { useState } from 'react';
import { FiArrowLeft, FiArrowRight } from 'react-icons/fi';

const prints = [
  { name: 'After Hours', image: 'after-hours', caption: 'City nocturne', alt: 'An orange sun sinks behind ink-black rooftops and a water tower.' },
  { name: 'High Water', image: 'high-water', caption: 'Coastal study', alt: 'A lone lighthouse stands above rolling teal waves in the moonlight.' },
  { name: 'Last Light', image: 'last-light', caption: 'Desert study', alt: 'A low red sun lights a winding road through sandstone mesas.' },
];

export default function ClubPrint({ fixed }: { fixed?: number }) {
  const [selected, setSelected] = useState(0);
  const index = fixed ?? selected;
  const print = prints[index];
  const number = String(index + 1).padStart(2, '0');
  function turn(direction: number) { setSelected(current => (current + direction + prints.length) % prints.length); }
  return <figure className="print">
    <div className="print-label eyebrow"><span><i className="registration" aria-hidden="true"/> Club print archive</span><span>Series 01 / Ed. {number}</span></div>
    <div className="print-mat"><div className="print-art">
      <img src={`/prints/${print.image}.svg`} width="720" height="490" alt={print.alt}/>
      <div className="print-imprint" aria-hidden="true"><span>WP • ORIGINAL EDITIONS</span><span>FIG. {number}</span></div>
      <div className="print-title" aria-hidden="true"><small>Plate N° {number}</small><strong>{print.name}</strong></div>
    </div></div>
    <figcaption><div aria-live={fixed === undefined ? 'polite' : 'off'}><span className="print-count">{number} / 03</span><span className="print-caption">{print.name} <i>— {print.caption}</i></span></div>
      {fixed === undefined && <div className="print-controls"><button type="button" onClick={() => turn(-1)} aria-label="Previous print"><FiArrowLeft/></button><button type="button" onClick={() => turn(1)} aria-label="Next print"><FiArrowRight/></button></div>}
    </figcaption>
  </figure>;
}
