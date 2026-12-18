// Header.jsx: the simplest kind of component, written for you: a function whose name starts with a capital
// letter and that returns JSX. It takes no props, so it looks the same every time.
export default function Header() {
  return (
    <header className="board-head">
      <img src="favicon.svg" alt="" width="40" height="40" />
      <h1>Day Board</h1>
    </header>
  );
}
