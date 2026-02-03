import React, { useState, useEffect, useRef } from 'react';
import { Atom, Activity, ShieldCheck, AlertTriangle } from 'lucide-react';

const MedicineDeconstructor = () => {
    const [medicines, setMedicines] = useState([]);
    const [selectedMedId, setSelectedMedId] = useState("");
    const [loading, setLoading] = useState(false);

    // Graph State
    const [nodes, setNodes] = useState([]); // { id, x, y, type, data }
    const [draggingId, setDraggingId] = useState(null);
    const containerRef = useRef(null);
    const dragOffset = useRef({ x: 0, y: 0 });

    useEffect(() => {
        fetch('http://localhost:3000/medicines')
            .then(res => res.json())
            .then(data => setMedicines(data))
            .catch(err => console.error("Failed to load medicines", err));
    }, []);

    const handleSelectMedicine = async (id) => {
        setSelectedMedId(id);
        if (!id) {
            setNodes([]);
            return;
        }

        setLoading(true);
        try {
            const res = await fetch(`http://localhost:3000/medicines/${id}/ingredients`);
            const data = await res.json();
            initializeGraph(data);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const initializeGraph = (medData) => {
        if (!containerRef.current) return;

        const { width, height } = containerRef.current.getBoundingClientRect();
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = 220;

        const newNodes = [];

        // 1. Central Node (The Medicine)
        newNodes.push({
            id: 'root',
            type: 'root',
            x: centerX - 80, // Centered minus half width (approx)
            y: centerY - 80,
            data: medData
        });

        // 2. Ingredient Nodes
        const total = medData.ingredients.length;
        medData.ingredients.forEach((ing, index) => {
            const angle = (index / total) * 2 * Math.PI - (Math.PI / 2); // Start from top
            const x = centerX + Math.cos(angle) * radius - 70; // Offset for node width
            const y = centerY + Math.sin(angle) * radius - 70;

            newNodes.push({
                id: ing.id,
                type: 'ingredient',
                x,
                y,
                data: ing
            });
        });

        setNodes(newNodes);
    };

    // --- DRAG HANDLERS ---
    const handleMouseDown = (e, id) => {
        e.stopPropagation(); // Prevent bubbling
        const node = nodes.find(n => n.id === id);
        if (!node) return;

        const containerRect = containerRef.current.getBoundingClientRect();
        // Calculate offset from the top-left of the node
        dragOffset.current = {
            x: e.clientX - containerRect.left - node.x,
            y: e.clientY - containerRect.top - node.y
        };
        setDraggingId(id);
    };

    const handleMouseMove = (e) => {
        if (!draggingId || !containerRef.current) return;

        const containerRect = containerRef.current.getBoundingClientRect();
        const newX = e.clientX - containerRect.left - dragOffset.current.x;
        const newY = e.clientY - containerRect.top - dragOffset.current.y;

        setNodes(prev => prev.map(n =>
            n.id === draggingId ? { ...n, x: newX, y: newY } : n
        ));
    };

    const handleMouseUp = () => {
        setDraggingId(null);
    };

    // Helper to get center point of a node for line drawing
    const getNodeCenter = (node) => {
        const size = node.type === 'root' ? 160 : 140; // Approx based on w-40/w-48
        return {
            x: node.x + size / 2,
            y: node.y + size / 2
        };
    };

    const rootNode = nodes.find(n => n.type === 'root');

    return (
        <div className="h-full flex flex-col p-8 bg-sand font-sans" onMouseUp={handleMouseUp}>
            {/* Header */}
            <div className="mb-6 flex justify-between items-end">
                <div>
                    <h2 className="text-3xl font-extrabold text-navy tracking-tight flex items-center gap-3">
                        <Atom className="text-coastal" size={32} />
                        Medicine Deconstructor
                    </h2>
                    <p className="text-navy/60 mt-2 font-medium">Interactive molecular composition analysis.</p>
                </div>

                {/* Selector */}
                <div className="w-80 relative z-50">
                    <select
                        className="w-full p-3 bg-white border border-tan rounded-xl text-navy font-bold focus:ring-2 focus:ring-navy/20 outline-none shadow-sm cursor-pointer"
                        value={selectedMedId}
                        onChange={(e) => handleSelectMedicine(e.target.value)}
                    >
                        <option value="">-- Select Formulation --</option>
                        {medicines.map(m => (
                            <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* VISUALIZATION CANVAS */}
            <div
                ref={containerRef}
                className="flex-1 bg-white/40 rounded-[2.5rem] border border-white shadow-inner relative overflow-hidden cursor-crosshair"
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseUp}
            >
                {/* Background Grid */}
                <div className="absolute inset-0 grid grid-cols-[repeat(40,minmax(0,1fr))] grid-rows-[repeat(40,minmax(0,1fr))] opacity-[0.05] pointer-events-none">
                    {[...Array(1600)].map((_, i) => (
                        <div key={i} className="border-[0.5px] border-navy"></div>
                    ))}
                </div>

                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <div className="animate-pulse text-navy/40 font-bold tracking-widest text-sm">ANALYZING COMPOSITION...</div>
                    </div>
                )}

                {/* NODES LAYER */}
                {!loading && nodes.length > 0 && (
                    <>
                        {/* SVG CONNECTIONS (Below Nodes) */}
                        <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
                            {nodes.filter(n => n.type === 'ingredient').map(node => {
                                const start = getNodeCenter(rootNode);
                                const end = getNodeCenter(node);
                                return (
                                    <line
                                        key={`line-${node.id}`}
                                        x1={start.x} y1={start.y}
                                        x2={end.x} y2={end.y}
                                        stroke="#1F2A36" // Navy
                                        strokeOpacity="0.2"
                                        strokeWidth="2"
                                        strokeDasharray="6 6"
                                    />
                                );
                            })}
                        </svg>

                        {/* RENDER NODES */}
                        {nodes.map(node => (
                            <div
                                key={node.id}
                                onMouseDown={(e) => handleMouseDown(e, node.id)}
                                className={`absolute flex flex-col items-center justify-center shadow-2xl transition-shadow cursor-grab active:cursor-grabbing select-none
                            ${node.type === 'root'
                                        ? 'w-40 h-40 rounded-full bg-navy text-sand border-4 border-white z-20'
                                        : 'w-36 h-36 rounded-2xl bg-white text-navy border border-tan/30 z-10 hover:border-navy/30'
                                    }
                            ${draggingId === node.id ? 'scale-105 shadow-2xl z-50' : ''}
                        `}
                                style={{
                                    transform: `translate(${node.x}px, ${node.y}px)`
                                }}
                            >
                                {node.type === 'root' ? (
                                    <>
                                        <div className="text-center px-4">
                                            <div className="font-black text-lg leading-tight">{node.data.name}</div>
                                            <div className="text-coastal text-[8px] font-bold tracking-widest mt-1 uppercase opacity-80">Composite</div>
                                        </div>
                                        {/* Decor Ring */}
                                        <div className="absolute inset-[-12px] border border-coastal/30 rounded-full w-[calc(100%+24px)] h-[calc(100%+24px)] pointer-events-none"></div>
                                    </>
                                ) : (
                                    <>
                                        {/* Icon Pill (Refined Colors) */}
                                        <div className={`mb-2 p-1.5 rounded-full ${node.data.drug.metabolicPathway === 'Liver' ? 'bg-orange-50 text-orange-800' : 'bg-coastal/30 text-navy'}`}>
                                            <Activity size={16} />
                                        </div>

                                        <div className="text-center px-2">
                                            <div className="text-[10px] font-bold text-navy/40 uppercase tracking-wider mb-0.5">{node.data.drug.drugClass}</div>
                                            <div className="text-sm font-extrabold text-navy leading-tight">{node.data.drug.name}</div>
                                            <div className="mt-1.5 text-[9px] font-bold bg-sand/50 px-2 py-0.5 rounded-full text-navy/60 inline-block">{node.data.strength}</div>
                                        </div>
                                    </>
                                )}
                            </div>
                        ))}
                    </>
                )}

                {!loading && nodes.length === 0 && !selectedMedId && (
                    <div className="absolute inset-0 flex items-center justify-center text-navy/20 font-bold pointer-events-none max-w-md text-center mx-auto">
                        <div className="flex flex-col items-center gap-4">
                            <Atom size={48} className="text-navy/10" />
                            <p>Select a formulation to begin structural analysis.</p>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
};

export default MedicineDeconstructor;
