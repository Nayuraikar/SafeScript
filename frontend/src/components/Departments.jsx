import React, { useEffect, useRef } from 'react';
import { Microscope, Network, Building2, ShieldBan } from 'lucide-react';
import './Departments.css';

const technologies = [
    {
        id: 1,
        name: "Deep Ingredient Analysis",
        icon: <Microscope size={32} />,
        desc: "We don't just check brand names. SafeScript breaks every pill down to its atomic ingredients (like Paracetamol) to find hidden conflicts that other systems miss."
    },
    {
        id: 2,
        name: "Unified Patient Timeline",
        icon: <Network size={32} />,
        desc: "One patient, one record. Whether they visit Mayo Clinic or Johns Hopkins, their medical history, allergies, and active meds follow them instantly."
    },
    {
        id: 3,
        name: "Dynamic Hospital Protocols",
        icon: <Building2 size={32} />,
        desc: "Smart permissions that adapt in real-time. The system automatically tightens safety rules when a patient is admitted to the ICU or ER."
    },
    {
        id: 4,
        name: "Zero-Tolerance Allergy Shield",
        icon: <ShieldBan size={32} />,
        desc: "A hard-stop defense system. If a patient is allergic, the system physically blocks the prescription. No overrides allowed for critical risks."
    },
];

const Departments = () => {
    const observerRef = useRef(null);

    useEffect(() => {
        observerRef.current = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('scroll-animate');
                }
            });
        }, { threshold: 0.1 });

        const cards = document.querySelectorAll('.feature-card');
        cards.forEach(card => observerRef.current.observe(card));

        return () => observerRef.current.disconnect();
    }, []);

    return (
        <section className="features-section" id="features">
            {technologies.map((tech, index) => (
                <div
                    className="feature-card"
                    key={tech.id}
                    style={{ '--delay': `${index * 0.2}s` }}
                >
                    <div className="f-icon">
                        {tech.icon}
                    </div>
                    <h3>{tech.name}</h3>
                    <p>{tech.desc}</p>
                </div>
            ))}
        </section>
    );
};

export default Departments;
