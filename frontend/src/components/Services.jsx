import React from 'react';
import './Services.css';
import { Layers, Zap, Radio, FileCheck } from 'lucide-react';

const capabilities = [
    { id: 1, title: "Smart Unzipping", desc: "Automatically deconstructs complex multi-drug formulas." },
    { id: 2, title: "Feedback Loop", desc: "AI that learns from every doctor's decision." },
    { id: 3, title: "Real-Time Sync", desc: "Instant updates across 20+ hospital nodes." },
    { id: 4, title: "Audit Ready", desc: "Complete transparency for every medical action." },
];

const Services = () => {
    return (
        <section className="nova-services" id="engine">
            <div className="section-container">
                <div className="services-layout">
                    <div className="services-text">
                        <h2>Built on Data.<br />Driven by Safety.</h2>
                        <p className="lead">SafeScript eliminates ambiguity by treating medical interactions as a high-stakes data challenge.</p>
                        <ul className="service-list">
                            <li className="service-item"><Layers size={20} className="text-teal-300" /> <strong>Deep Ingredient Deconstruction</strong></li>
                            <li className="service-item"><Zap size={20} className="text-teal-300" /> <strong>50ms Interaction Check Latency</strong></li>
                            <li className="service-item"><Radio size={20} className="text-teal-300" /> <strong>Cross-Node Synchronization</strong></li>
                            <li className="service-item"><FileCheck size={20} className="text-teal-300" /> <strong>Immutable Audit Logs</strong></li>
                        </ul>
                    </div>

                    <div className="services-cards">
                        {capabilities.map(cap => (
                            <div className="service-mini-card" key={cap.id}>
                                <h4>{cap.title}</h4>
                                <p>{cap.desc}</p>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
};

export default Services;
