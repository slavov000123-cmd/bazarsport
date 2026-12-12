export default function CategoryMark({category, size = 22}: {category: string; size?: number}) {
  const corner = category === 'elite';
  const width = Math.round(size * (corner ? 128/120 : 173/104));
  return <img alt="" aria-hidden="true"
    src={corner ? '/assets/platform/corner-hunter-mark.svg' : '/assets/platform/bet-strike-mark.svg'}
    width={width} height={size}
    style={{display:'inline-block', verticalAlign:'middle', marginRight:'0.45em', width, height:size}} />;
}
