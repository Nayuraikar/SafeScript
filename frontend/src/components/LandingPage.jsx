import React from 'react';
import Navbar from './Navbar';
import Hero from './Hero';
import Departments from './Departments';
import Services from './Services';
import './LandingPage.css';

const LandingPage = ({ onLoginClick }) => {
    return (
        <div className="landing-container">
            <Navbar onLoginClick={onLoginClick} />
            <Hero />
            <Departments />
            <Services />


        </div>
    );
};

export default LandingPage;
