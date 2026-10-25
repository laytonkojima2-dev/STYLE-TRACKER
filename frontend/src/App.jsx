import React from 'react';

export default function App() {
  return (
    <main className="page-shell">
      <nav className="topbar" aria-label="Main navigation">
        <a className="brand" href="#home" aria-label="Style Tracker home">
          <span className="brand-mark">S</span>
          <span>style<span className="brand-light">tracker</span></span>
        </a>
        <a className="nav-link" href="#about">A little about us <span aria-hidden="true">↗</span></a>
      </nav>

      <section className="hero" id="home">
        <div className="hero-copy">
          <p className="eyebrow"><span className="sparkle">✳</span> YOUR STYLE, IN GOOD COMPANY</p>
          <h1>Welcome to<br /><em>Style Tracker.</em></h1>
          <p className="intro">A little space to keep track of what you wear, find what feels right, and make getting dressed the easiest part of your day.</p>
          <button className="start-button" type="button" onClick={() => document.getElementById('closet').scrollIntoView({ behavior: 'smooth' })}>
            Let’s get started <span aria-hidden="true">↗</span>
          </button>
          <div className="note"><span className="note-star">✳</span><span>Made for real life, and all the little<br />moments that make it yours.</span></div>
        </div>

        <div className="hero-art" aria-label="Illustration of a thoughtfully styled outfit">
          <div className="sun"></div>
          <div className="art-label label-one">the everyday edit <span>✳</span></div>
          <div className="hanger hanger-one"></div>
          <div className="hanger hanger-two"></div>
          <div className="coat">
            <div className="coat-collar left"></div><div className="coat-collar right"></div>
            <div className="coat-seam"></div><div className="coat-button one"></div><div className="coat-button two"></div>
          </div>
          <div className="scarf"></div>
          <div className="art-label label-two">wear what feels good</div>
          <div className="art-stamp">ST<br /><span>✳</span><br />YLE</div>
        </div>
      </section>

      <section className="below" id="closet">
        <span className="below-icon">✳</span>
        <div><p className="eyebrow">A FRESH START</p><h2>Your closet, with a little more clarity.</h2></div>
        <p className="below-copy">Your style story starts here. We’re getting things ready for you.</p>
      </section>
      <footer id="about"><span>STYLE TRACKER</span><span>Find your feel-good, one outfit at a time.</span></footer>
    </main>
  );
}
