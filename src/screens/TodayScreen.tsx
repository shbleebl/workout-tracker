export function TodayScreen() {
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <section>
      <h1>{today}</h1>
      <p className="muted">Today's clients will appear here (build step 5).</p>
    </section>
  );
}
