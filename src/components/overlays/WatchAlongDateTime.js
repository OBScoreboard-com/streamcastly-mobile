import React, { useState, useEffect } from 'react';
import SvgArt from './SvgArt';
import { setField } from './WebOverlay';
import a_watch_along_date_blue from '../../assets/overlays/web/watch-along-date-blue';
import a_watch_along_date_teal from '../../assets/overlays/web/watch-along-date-teal';
import a_watch_along_time_blue from '../../assets/overlays/web/watch-along-time-blue';
import a_watch_along_time_teal from '../../assets/overlays/web/watch-along-time-teal';

export function WatchAlongDate({ variant = 'teal', width, style }) {
  const [date, setDate] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setDate(new Date());
    }, 10000); // update every 10 seconds
    return () => clearInterval(timer);
  }, []);

  const day = String(date.getDate());
  const month = date.toLocaleString('en-US', { month: 'short' }).toUpperCase();

  const xml = variant === 'blue' ? a_watch_along_date_blue : a_watch_along_date_teal;
  const transforms = [
    setField('f1', day),
    setField('f2', month)
  ];

  return <SvgArt xml={xml} width={width} style={style} transforms={transforms} />;
}

export function WatchAlongTime({ variant = 'teal', width, style }) {
  const [date, setDate] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setDate(new Date());
    }, 1000); // update every second for live clock accuracy
    return () => clearInterval(timer);
  }, []);

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 should be 12
  const timeStr = `${hours}:${minutes} ${ampm}`;

  const xml = variant === 'blue' ? a_watch_along_time_blue : a_watch_along_time_teal;
  const transforms = [
    setField('f1', timeStr)
  ];

  return <SvgArt xml={xml} width={width} style={style} transforms={transforms} />;
}
