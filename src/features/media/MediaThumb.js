import React, {useState, useEffect} from 'react';
import {Image} from 'react-native';
import {thumbUrl} from './data';

// Renders a media image at a downscaled transform URL (cheaper to fetch/decode
// for grid tiles). If the transform endpoint isn't enabled on the project — or
// the file is an SVG / non-Supabase URL — it falls back to the original URL on
// error, so thumbnails always render. Built on RN's <Image> (caches by default);
// see the note in the chat about not needing react-native-fast-image.
export default function MediaThumb({url, width = 240, style, resizeMode = 'contain'}) {
  const [errored, setErrored] = useState(false);
  useEffect(() => setErrored(false), [url]);
  const src = errored ? url : thumbUrl(url, width);
  return (
    <Image
      source={{uri: src}}
      style={style}
      resizeMode={resizeMode}
      onError={() => {
        if (!errored && src !== url) setErrored(true);
      }}
    />
  );
}
