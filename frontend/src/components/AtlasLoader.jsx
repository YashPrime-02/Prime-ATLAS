export default function AtlasLoader({ label = 'Plotting your memories' }) {
  return (
    <div className="atlas-loader">
      <div className="loader-orbit"><span /><i /><b /></div>
      <p>{label}</p>
    </div>
  )
}
