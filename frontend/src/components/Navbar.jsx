import React from 'react';
import './Navbar.css';
import { ShieldAlert } from 'lucide-react';

const Navbar = ({ onLoginClick }) => {
    return (
        <nav className="nova-navbar">
            <div className="nova-navbar-container">
                <div className="nova-logo">
                    <ShieldAlert className="logo-icon" size={28} />
                    <span className="logo-text">SafeScript</span>
                </div>
                {/* Navigation links removed as requested */}
                <div className="nova-nav-links"></div>
                <button className="nova-btn-primary" onClick={onLoginClick}>
                    Login / Access Portal
                </button>
            </div>
        </nav>
    );
};

export default Navbar;
