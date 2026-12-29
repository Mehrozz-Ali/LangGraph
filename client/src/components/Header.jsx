// Static header: the menu items are only for looks
export default function Header() {
  return (
    <header className="header">
      <div className="logo">Perplexity 2.0</div>
      <nav>
        <span>HOME</span>
        <span className="selected">CHAT</span>
        <span>CONTACTS</span>
        <span>SETTINGS</span>
      </nav>
    </header>
  );
}