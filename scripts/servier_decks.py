"""
Library decks illustrated with Servier Medical Art (SMART, https://smart.servier.com, CC BY 4.0).
Card names follow standard anatomy and histology textbooks; the short explanations are written for Zekimo.

    python3 scripts/servier_decks.py        (needs the prepared slides, see servier_pics.py)
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from servier_pics import make, slug

ROOT = os.path.join(os.path.dirname(__file__), '..', 'public', 'data', 'community')
CREDIT = 'Pictures: Servier Medical Art (CC BY 4.0).'

D, N, H, A, E, EN, O, NC, B, R, U, DE, T, MU, RE, INF, MI = (
    'Digestive-system', 'Nervous-system', 'Heart-physiology', 'Arteries-physiology', 'ENT', 'ENT', 'Ophthalmology',
    'Neural-cells', 'Blood-immunology', 'Respiratory-system', 'Urinary-system', 'Dermatology', 'Tissues', 'Muscles',
    'Reproduction', 'Infectiology', 'Microbiology-cell-culture')

DECKS = {}
EYE = (0.52, 0.31, 0.86, 0.85)
MUS6 = (0.15, 0.18, 0.8, 0.9)
HL = (0.565, 0.45, 0.83, 0.92)
OPT = (0.33, 0.245, 0.615, 0.925)
MEN = {'crop': (0.31, 0.49, 0.43, 0.64), 'push': 0, 'k': 0.045}
KID = (0.16, 0.22, 0.42, 0.88)
NEPH = (0.15, 0.27, 0.5, 0.88)
ABD = (0.255, 0.5, 0.385, 0.945)

DECKS['digestive-system'] = dict(
    title='Digestive system', icon='1f37d', level='Anatomy', category='anatomy',
    description='The digestive tract from mouth to anus, the teeth, liver and pancreas, with pictures.',
    cards=[
        ('Esophagus', 'Muscular tube that carries swallowed food from the throat to the stomach', ('L', D, 3, 'Esophagus')),
        ('Stomach', 'J-shaped sac that churns food with acid and pepsin and starts protein digestion', ('L', D, 3, 'Stomach', {'crop': ABD})),
        ('Liver', 'Largest internal organ; makes bile, stores glycogen and cleans the blood', ('L', D, 3, 'Liver', {'crop': ABD})),
        ('Gallbladder', 'Small sac under the liver that stores and concentrates bile', ('L', D, 3, 'Gall bladder', {'crop': ABD})),
        ('Pancreas', 'Gland behind the stomach; makes digestive enzymes and the hormones insulin and glucagon', ('L', D, 3, 'Pancreas', {'crop': ABD})),
        ('Duodenum', 'First part of the small intestine; receives bile and pancreatic juice', ('L', D, 3, 'Duodenum', {'crop': ABD})),
        ('Small intestine', 'Long coiled tube where most digestion and absorption of nutrients happens', ('L', D, 3, 'Small intestine', {'crop': ABD})),
        ('Ileum', 'Last part of the small intestine; absorbs vitamin B12 and bile salts', ('L', D, 3, 'Ileum', {'crop': ABD})),
        ('Large intestine (colon)', 'Absorbs water and salts and turns what is left into faeces', ('L', D, 3, 'Colon', {'crop': ABD})),
        ('Caecum', 'Pouch at the start of the large intestine, where the ileum joins it', ('L', D, 28, 'Caecum')),
        ('Appendix', 'Narrow finger-shaped pouch hanging from the caecum', ('L', D, 28, 'Appendix')),
        ('Ascending colon', 'Part of the colon that runs up the right side of the abdomen', ('L', D, 28, 'Ascending colon')),
        ('Transverse colon', 'Part of the colon that crosses the abdomen from right to left', ('L', D, 28, 'Transverse colon')),
        ('Descending colon', 'Part of the colon that runs down the left side of the abdomen', ('L', D, 28, 'Descendant colon')),
        ('Sigmoid colon', 'S-shaped last part of the colon, leading into the rectum', ('L', D, 28, 'Sigmoid')),
        ('Rectum', 'Straight end of the large intestine that holds faeces until defecation', ('L', D, 28, 'Rectum')),
        ('Anus', 'Opening at the end of the digestive tract, closed by two sphincter muscles', ('L', D, 28, 'Anus')),
        ('Tongue', 'Muscle that moves food, helps swallowing and speech, and carries taste buds', ('L', D, 7, 'Tongue')),
        ('Palate', 'Roof of the mouth; separates the mouth from the nasal cavity', ('L', D, 7, 'Palate')),
        ('Uvula', 'Small fleshy lobe hanging from the back of the soft palate', ('L', D, 7, 'Uvula')),
        ('Palatine tonsil', 'Lymphoid tissue on each side of the back of the throat', ('L', D, 7, 'Palatine tonsil')),
        ('Enamel', 'Hardest substance in the body; covers the crown of a tooth', ('L', D, 12, 'Enamel')),
        ('Dentin', 'Yellowish bone-like layer under the enamel; makes up most of the tooth', ('L', D, 12, 'Dentin')),
        ('Pulp cavity', 'Soft centre of the tooth holding its nerves and blood vessels', ('L', D, 12, 'Pulp cavity')),
        ('Cementum', 'Thin bone-like layer covering the root of a tooth', ('L', D, 12, 'Cementum')),
        ('Gingiva (gum)', 'Soft tissue covering the jaw bone around the teeth', ('L', D, 12, 'Gum')),
        ('Fundus of the stomach', 'Rounded top part of the stomach, above where the esophagus enters', ('L', D, 13, 'Fundus')),
        ('Pylorus', 'Outlet of the stomach; its sphincter controls emptying into the duodenum', ('L', D, 13, 'Pylorus')),
        ('Hepatocyte', 'Main liver cell; makes bile and proteins and processes nutrients and toxins', ('L', D, 18, 'Hepatocyte')),
        ('Kupffer cell', 'Macrophage lining the liver sinusoids; removes bacteria and old red blood cells', ('L', D, 18, 'Kupffer cell')),
        ('Intestinal villus', 'Finger-like fold of the small-intestine lining that enlarges the surface for absorption', ('S', D, 26, None)),
        ('Lacteal', 'Lymph vessel in the centre of each villus that takes up fats', ('L', D, 26, 'Lacteal')),
        ('Pancreatic islet (islet of Langerhans)', 'Cluster of hormone-making cells in the pancreas (insulin, glucagon)', ('M', D, 21, [(0.656, 0.655, 0.033)], {'crop': (0.55, 0.5, 0.78, 0.86)})),
        ('Pancreatic duct', 'Duct that carries pancreatic juice into the duodenum', ('L', D, 21, 'Pancreatic duct', {'crop': (0.09, 0.26, 0.47, 0.84)})),
    ])

DECKS['nervous-system'] = dict(
    title='Brain and nervous system', icon='1f9e0', level='Anatomy', category='anatomy',
    description='Parts of the brain, its lobes and areas, the meninges and the neuron, with pictures.',
    cards=[
        ('Cerebral cortex', 'Folded outer layer of grey matter; thinking, perception and voluntary movement', ('L', N, 6, 'Cortex')),
        ('Corpus callosum', 'Thick band of nerve fibres joining the left and right hemispheres', ('L', N, 6, 'Corpus callosum')),
        ('Thalamus', 'Relay station that passes sensory signals on to the cortex', ('L', N, 6, 'Thalamus')),
        ('Hypothalamus', 'Controls body temperature, hunger, thirst and the pituitary gland', ('L', N, 6, 'Hypothalamus')),
        ('Pituitary gland (hypophysis)', '"Master gland" under the brain; its hormones control other glands', ('L', N, 6, 'Hypophysis')),
        ('Optic chiasm', 'Where the two optic nerves meet and half of their fibres cross over', ('L', N, 6, 'Optic chiasma')),
        ('Cerebellum', 'Coordinates movement, balance and posture', ('L', N, 6, 'Cerebellum')),
        ('Brainstem', 'Midbrain, pons and medulla; controls breathing, heart rate and other vital functions', ('L', N, 6, 'Brain stem')),
        ('Spinal cord', 'Column of nerve tissue in the spine carrying signals between brain and body', ('L', N, 6, 'Spinal cord')),
        ('Fourth ventricle', 'Fluid-filled space between the brainstem and the cerebellum', ('L', N, 6, '4th ventricle')),
        ('Fornix', 'Arched bundle of fibres carrying signals out of the hippocampus', ('L', N, 7, 'Fornix')),
        ('Hippocampus', 'Seahorse-shaped structure in the temporal lobe; forms new memories', ('L', N, 7, 'Hippocampus')),
        ('Amygdala', 'Almond-shaped nucleus that processes fear and other emotions', ('L', N, 7, 'Amygdala')),
        ('Cingulate gyrus', 'Fold above the corpus callosum involved in emotion and attention', ('L', N, 7, 'Cingulate gyrus')),
        ('Mammillary bodies', 'Pair of small round bumps under the brain that help with memory', ('L', N, 7, 'Mammillary body')),
        ('Caudate nucleus', 'C-shaped basal ganglion involved in movement and learning', ('L', N, 19, 'Caudate nucleus')),
        ('Putamen', 'Basal ganglion that helps control movement', ('L', N, 19, 'Putamen')),
        ('Globus pallidus', 'Basal ganglion that tones down unwanted movement', ('L', N, 19, 'Globus pallidus')),
        ('Prefrontal cortex', 'Front of the frontal lobe; planning, decisions and personality', ('F', N, 11, ['E43C84'], {'tol': 50})),
        ('Primary motor cortex', 'Strip just in front of the central sulcus that starts voluntary movements', ('F', N, 11, ['E43C3C', 'E42424'], {'tol': 45})),
        ('Primary somatosensory cortex', 'Strip just behind the central sulcus that feels touch, pain and temperature', ('F', N, 11, ['9CCCE4', '84CCFC'], {'tol': 40})),
        ('Visual cortex', 'Area in the occipital lobe that processes what the eyes see', ('F', N, 11, ['E49CCC'], {'tol': 35, 'region': (0.58, 0.35, 0.75, 0.75)})),
        ("Broca's area", 'Area in the left frontal lobe for producing speech', ('L', N, 11, 'Broca')),
        ("Wernicke's area", 'Area in the left temporal lobe for understanding language', ('L', N, 11, 'Wernicke')),
        ('Auditory cortex', 'Area in the temporal lobe that processes sound', ('L', N, 11, 'Auditory area')),
        ('Dura mater', 'Tough outer layer of the meninges', ('F', N, 27, ['D6E9EC'], {'tol': 16, 'paint': '3B82F6'})),
        ('Arachnoid mater', 'Thin web-like middle layer of the meninges', ('F', N, 27, ['009DAE'], {'tol': 45, 'paint': 'DB2777'})),
        ('Pia mater', 'Delicate inner layer of the meninges that hugs the brain', ('F', N, 27, ['56AE5A'], {'tol': 45, 'paint': 'EA580C'})),
        ('Cell body (soma)', 'Part of a neuron that holds the nucleus', ('L', NC, 5, 'Soma')),
        ('Dendrite', 'Short branch of a neuron that receives signals', ('L', NC, 5, 'Dendrite')),
        ('Axon', 'Long fibre that carries signals away from the cell body', ('L', NC, 5, 'Axon')),
        ('Myelin sheath', 'Fatty insulating wrap around an axon that speeds up signals', ('L', NC, 5, 'Myelin sheath')),
        ('Node of Ranvier', 'Gap in the myelin sheath where the signal jumps along', ('L', NC, 5, 'Node of Ranvier')),
        ('Synapse', 'Junction where a neuron passes its signal to the next cell', ('L', NC, 5, 'Synapses')),
    ])

DECKS['heart-vessels'] = dict(
    title='Heart and blood vessels', icon='1fac0', level='Anatomy', category='anatomy',
    description='Chambers, valves and great vessels, the conduction system, the heart wall and vessel layers, with pictures.',
    cards=[
        ('Right atrium', 'Upper right chamber; receives oxygen-poor blood from the body', 'HEART:ra'),
        ('Right ventricle', 'Lower right chamber; pumps blood to the lungs', 'HEART:rv'),
        ('Left atrium', 'Upper left chamber; receives oxygen-rich blood from the lungs', 'HEART:la'),
        ('Left ventricle', 'Thick-walled lower left chamber; pumps blood to the whole body', 'HEART:lv'),
        ('Aorta', 'Largest artery; carries oxygen-rich blood from the left ventricle to the body', 'HEART:aorta'),
        ('Pulmonary trunk', 'Artery that carries oxygen-poor blood from the right ventricle to the lungs', 'HEART:pt'),
        ('Superior vena cava', 'Large vein bringing blood from the head and arms back to the right atrium', 'HEART:svc'),
        ('Inferior vena cava', 'Large vein bringing blood from the lower body back to the right atrium', 'HEART:ivc'),
        ('Tricuspid valve', 'Valve between the right atrium and right ventricle', 'HEART:tri'),
        ('Mitral valve', 'Two-flap valve between the left atrium and left ventricle', 'HEART:mitral'),
        ('Interventricular septum', 'Muscular wall between the two ventricles', 'HEART:septum'),
        ('Chordae tendineae', 'Tendon cords that tie the valve flaps to the papillary muscles', 'HEART:chordae'),
        ('Sinoatrial (SA) node', 'Natural pacemaker in the right atrium that starts each heartbeat', ('L', H, 7, 'SA node')),
        ('Atrioventricular (AV) node', 'Delays the beat signal, then passes it to the ventricles', ('L', H, 7, 'AV node')),
        ('Bundle of His', 'Carries the signal from the AV node into the septum', ('L', H, 7, 'Common bundle')),
        ('Bundle branches', 'Left and right branches carrying the signal down the septum', ('L', H, 7, 'Bundle branches')),
        ('Purkinje fibres', 'Fibres that spread the signal through the ventricle walls', ('L', H, 7, 'Purkinje fibers')),
        ('Pericardium', 'Double-walled sac around the heart', ('F', H, 18, ['D8BABA', 'EE89A6'], {'crop': HL, 'region': HL, 'tol': 45})),
        ('Myocardium', 'Thick muscle layer of the heart wall', ('F', H, 18, ['E76161', 'C84848'], {'crop': HL, 'region': HL, 'tol': 55})),
        ('Endocardium', 'Smooth inner lining of the heart chambers and valves', ('F', H, 18, ['F8CFE0'], {'crop': HL, 'region': HL, 'tol': 30})),
        ('Epicardium', 'Outer layer of the heart wall (the visceral layer of the serous pericardium)', ('F', H, 18, ['EF863F'], {'crop': HL, 'region': HL, 'tol': 45})),
        ('Pericardial cavity', 'Thin fluid-filled space between the pericardium layers that lets the heart move freely', ('L', H, 18, 'Pericardial space', {'idx': [0], 'crop': (0.36, 0.24, 0.52, 0.4), 'push': 0.2, 'k': 0.06})),
        ('Tunica intima', 'Inner layer of a blood vessel, lined with endothelium', ('L', A, 15, 'Tunica intima')),
        ('Tunica media', 'Middle layer of a blood vessel: smooth muscle and elastic fibres', ('L', A, 15, 'Tunica media')),
        ('Tunica externa (adventitia)', 'Outer connective-tissue layer of a blood vessel', ('L', A, 15, 'Tunica externa')),
        ('Venous valve', 'Flap inside a vein that stops blood flowing backwards', ('L', A, 15, 'Valve')),
    ])

DECKS['eye-ear'] = dict(
    title='Eye and ear', icon='1f441', level='Anatomy', category='anatomy',
    description='Parts of the eye, the visual pathway and the ear, with pictures.',
    cards=[
        ('Cornea', 'Clear dome at the front of the eye that bends incoming light', 'EYE:cornea'),
        ('Iris', 'Coloured ring of muscle that changes the size of the pupil', 'EYE:iris'),
        ('Pupil', 'Opening in the middle of the iris that lets light in', 'EYE:pupil'),
        ('Lens', 'Clear flexible disc that focuses light onto the retina', 'EYE:lens'),
        ('Ciliary body', 'Ring of muscle that changes the shape of the lens; makes aqueous humour', 'EYE:ciliary'),
        ('Retina', 'Light-sensitive layer at the back of the eye, with rods and cones', 'EYE:retina'),
        ('Choroid', 'Layer rich in blood vessels between the retina and the sclera', 'EYE:choroid'),
        ('Sclera', 'Tough white outer coat of the eye', 'EYE:sclera'),
        ('Vitreous body', 'Clear jelly that fills the eye behind the lens', 'EYE:vitreous'),
        ('Optic nerve', 'Carries visual signals from the retina to the brain', ('L', O, 9, 'Optic nerve', {'crop': OPT})),
        ('Optic tract', 'Fibres running from the optic chiasm to the thalamus', ('L', O, 9, 'Optic tract', {'crop': OPT})),
        ('Lateral geniculate nucleus', 'Relay in the thalamus that passes visual signals to the visual cortex', ('L', O, 9, 'Lateral geniculate', {'crop': OPT})),
        ('Tympanic membrane (eardrum)', 'Thin membrane that vibrates when sound reaches it', ('M', EN, 11, [(0.6398, 0.6568, 0.022)])),
        ('Malleus (hammer)', 'First of the three ear bones, attached to the eardrum', ('L', EN, 11, 'Hammer')),
        ('Incus (anvil)', 'Middle ear bone between the malleus and the stapes', ('L', EN, 11, 'Anvil')),
        ('Stapes (stirrup)', 'Smallest bone in the body; pushes on the oval window of the inner ear', ('L', EN, 11, 'Stirrup')),
        ('Cochlea', 'Snail-shaped inner-ear organ that turns vibrations into nerve signals', ('L', EN, 11, 'Cochlea')),
        ('Cochlear nerve', 'Carries hearing signals from the cochlea to the brain', ('L', EN, 11, 'Auditive nerve')),
        ('Semicircular canals', 'Three fluid-filled loops in the inner ear that sense head rotation', 'EAR:canals'),
        ('Auricle (pinna)', 'Visible flap of the outer ear that collects sound', 'EAR:auricle'),
        ('Ear canal', 'Tube leading from the outer ear to the eardrum', 'EAR:canal'),
    ])

DECKS['respiratory-system'] = dict(
    title='Respiratory system', icon='1fac1', level='Anatomy', category='anatomy',
    description='The airways from the nose to the alveoli, the lungs and the diaphragm, with pictures.',
    cards=[
        ('Nasal cavity', 'Space behind the nose that warms, moistens and filters air', ('L', R, 3, 'Nose')),
        ('Pharynx', 'Throat; shared passage for air and food', ('L', R, 3, 'Pharynx')),
        ('Larynx', 'Voice box; holds the vocal cords and guards the airway', ('L', R, 3, 'Larynx')),
        ('Trachea', 'Windpipe; tube held open by C-shaped rings of cartilage', ('L', R, 3, 'Trachea')),
        ('Main bronchus', 'One of the two branches of the trachea, one into each lung', ('L', R, 3, 'Bronchus')),
        ('Bronchiole', 'Small airway without cartilage leading to the alveoli', ('L', R, 3, 'Bronchiole')),
        ('Alveoli', 'Tiny air sacs where oxygen enters the blood and carbon dioxide leaves', 'LUNG:alveoli'),
        ('Lungs', 'Pair of spongy organs in the chest where gas exchange happens', ('S', R, 5, None)),
        ('Lobes of the lungs', 'The right lung has three lobes, the left lung two', ('S', R, 8, None)),
        ('Diaphragm', 'Dome-shaped muscle under the lungs; it flattens to pull air in', 'LUNG:diaphragm'),
    ])

DECKS['urinary-system'] = dict(
    title='Urinary system', icon='1f4a7', level='Anatomy', category='anatomy',
    description='Kidneys, urinary tract and the parts of the nephron, with pictures.',
    cards=[
        ('Kidney', 'Bean-shaped organ that filters the blood and makes urine', ('L', U, 3, 'Kidneys', {'idx': [0]})),
        ('Ureter', 'Tube carrying urine from a kidney to the bladder', ('L', U, 3, 'Ureters', {'idx': [0]})),
        ('Urinary bladder', 'Stretchy muscular sac that stores urine', ('L', U, 3, 'Bladder', {'idx': [0]})),
        ('Urethra', 'Tube carrying urine out of the body', ('L', U, 3, 'Urethra', {'idx': [0]})),
        ('Prostate', 'Gland under the male bladder that surrounds the urethra and adds fluid to semen', ('L', U, 3, 'Prostate')),
        ('Renal cortex', 'Outer layer of the kidney, where blood is filtered', 'KIDNEY:cortex'),
        ('Renal pyramids (medulla)', 'Cone-shaped inner regions of the kidney that collect urine', 'KIDNEY:medulla'),
        ('Renal pelvis', 'Funnel inside the kidney where urine gathers before the ureter', 'KIDNEY:pelvis'),
        ('Nephron', 'Microscopic filtering unit of the kidney; about a million in each kidney', ('S', U, 8, None)),
        ('Renal corpuscle', 'Glomerulus (knot of capillaries) inside Bowman’s capsule, where blood is filtered', ('S', U, 10, None)),
        ('Proximal convoluted tubule', 'First twisted part of the tubule; takes back most water, salt and glucose', 'NEPHRON:pct'),
        ('Loop of Henle', 'U-shaped part of the tubule that helps concentrate urine', 'NEPHRON:loop'),
        ('Distal convoluted tubule', 'Later twisted part of the tubule that fine-tunes salt balance', 'NEPHRON:dct'),
        ('Collecting duct', 'Gathers urine from many nephrons; ADH controls how much water it takes back', 'NEPHRON:cd'),
    ])

DECKS['blood-cells'] = dict(
    title='Blood and immune cells', icon='1fa78', level='Biology', category='biology',
    description='Red and white blood cells, platelets and the immune cells, with pictures.',
    cards=[
        ('Red blood cell (erythrocyte)', 'Disc-shaped cell without a nucleus; carries oxygen with haemoglobin', ('S', B, 4, None)),
        ('Neutrophil', 'Most common white blood cell; lobed nucleus; swallows bacteria', ('S', B, 8, None)),
        ('Eosinophil', 'White blood cell with red-staining granules; fights parasites, involved in allergy', ('S', B, 9, None)),
        ('Basophil', 'Rare white blood cell with dark granules; releases histamine', ('S', B, 10, None)),
        ('Monocyte', 'Large white blood cell with a kidney-shaped nucleus; becomes a macrophage in tissues', ('S', B, 13, None)),
        ('Macrophage', 'Big tissue cell that swallows microbes, dead cells and debris', ('C', B, 11, 'Macrophage')),
        ('Lymphocyte', 'Small white blood cell with a large round nucleus (B, T and NK cells)', ('S', B, 16, None)),
        ('T lymphocyte', 'Matures in the thymus; kills infected cells or directs the immune response', ('C', B, 15, 'T lymphocyte')),
        ('B lymphocyte', 'Becomes a plasma cell that makes antibodies', ('C', B, 15, 'B lymphocyte', {'crop': (0.668, 0.71, 0.77, 0.882), 'erase': [(0.64, 0.6, 0.679, 0.738)]})),
        ('Natural killer (NK) cell', 'Lymphocyte that kills virus-infected and tumour cells without prior contact', ('C', B, 15, 'NK cell')),
        ('Platelets (thrombocytes)', 'Cell fragments that clump together to stop bleeding', ('S', B, 12, None)),
        ('Megakaryocyte', 'Giant bone-marrow cell that breaks up into platelets', ('C', B, 11, 'Megakaryocyte')),
        ('Hematopoietic stem cell', 'Bone-marrow stem cell that gives rise to every kind of blood cell', ('C', B, 15, 'Hematopoietic stem cell')),
        ('Dendritic cell', 'Branched immune cell that shows pieces of microbes to T cells', ('S', B, 18, None)),
        ('Antibody (immunoglobulin)', 'Y-shaped protein that locks onto one specific antigen', ('S', B, 25, None)),
        ('Sickle cell', 'Crescent-shaped red blood cell seen in sickle cell disease', ('S', B, 6, None)),
        ('Fibrin', 'Protein threads that form the mesh of a blood clot', ('S', B, 28, None)),
    ])

DECKS['tissues-skin'] = dict(
    title='Tissues and skin', icon='1f9eb', level='Histology', category='biology',
    description='Types of epithelium, cell junctions, connective tissue and the layers and cells of the skin, with pictures.',
    cards=[
        ('Simple squamous epithelium', 'One layer of flat cells; lines blood vessels and the air sacs of the lungs', ('S', T, 7, None)),
        ('Simple cuboidal epithelium', 'One layer of cube-shaped cells; lines kidney tubules and small glands', ('S', T, 3, None)),
        ('Simple columnar epithelium', 'One layer of tall cells; lines the stomach and intestines', ('S', T, 4, None)),
        ('Stratified squamous epithelium', 'Many layers of cells, flat at the surface; protects skin, mouth and esophagus', ('S', T, 8, None)),
        ('Pseudostratified columnar epithelium', 'One layer of cells of different heights, often with cilia; lines the airways', ('S', T, 9, None)),
        ('Goblet cell', 'Cup-shaped cell in the epithelium that makes mucus', 'TISSUE:goblet'),
        ('Tight junction', 'Seal between neighbouring cells that stops leaks between them', ('S', T, 13, None)),
        ('Gap junction', 'Tiny channels that let ions pass straight from one cell to the next', ('S', T, 12, None)),
        ('Desmosome', 'Spot weld that anchors neighbouring cells together', ('S', T, 14, None)),
        ('Fibroblast', 'Connective-tissue cell that makes collagen and other fibres', ('S', T, 15, None)),
        ('Collagen', 'Strong rope-like protein of tendons, skin and bone', ('S', T, 17, None)),
        ('Epidermis', 'Outer layer of the skin, made of layers of keratinocytes', ('M', DE, 3, [(0.47, 0.3, 0.035)])),
        ('Dermis', 'Layer under the epidermis with blood vessels, nerves, glands and hair follicles', ('M', DE, 3, [(0.43, 0.5, 0.05)])),
        ('Hypodermis (subcutaneous tissue)', 'Fatty layer under the skin that stores energy and keeps heat in', ('M', DE, 3, [(0.38, 0.79, 0.045)])),
        ('Keratinocyte', 'Main cell of the epidermis; makes keratin', ('L', DE, 5, 'Keratinocyte')),
        ('Melanocyte', 'Cell at the base of the epidermis that makes the pigment melanin', ('L', DE, 5, 'Melanocyte')),
        ('Langerhans cell', 'Immune cell in the epidermis that catches invaders', ('L', DE, 5, 'Langerhans')),
        ('Hair follicle', 'Pocket in the skin from which a hair grows', 'SKIN:follicle'),
        ('Sweat gland', 'Coiled gland in the dermis that releases sweat to cool the body', 'SKIN:sweat'),
    ])

DECKS['reproductive-system'] = dict(
    title='Reproductive system', icon='1f9ec', level='Anatomy', category='anatomy',
    description='Female and male reproductive organs and cells, with pictures.',
    cards=[
        ('Uterus', 'Hollow muscular organ where a fertilised egg implants and a baby grows', 'REPRO:uterus'),
        ('Fallopian tube', 'Tube from the ovary to the uterus; fertilisation usually happens here', 'REPRO:tube'),
        ('Ovary', 'Female gonad; releases eggs and makes oestrogen and progesterone', 'REPRO:ovary'),
        ('Cervix', 'Narrow lower part of the uterus that opens into the vagina', 'REPRO:cervix'),
        ('Endometrium', 'Inner lining of the uterus that thickens each cycle and is shed in menstruation', 'REPRO:endometrium'),
        ('Myometrium', 'Thick smooth-muscle wall of the uterus that contracts in labour', 'REPRO:myometrium'),
        ('Testis', 'Male gonad; makes sperm and testosterone', 'REPRO:testis'),
        ('Epididymis', 'Coiled tube on the back of the testis where sperm mature', 'REPRO:epididymis'),
        ('Sperm cell (spermatozoon)', 'Male sex cell with a head holding DNA and a tail for swimming', ('S', RE, 11, None)),
    ])

DECKS['microbes'] = dict(
    title='Microbes and viruses', icon='1f9a0', level='Biology', category='biology',
    description='Bacteria, viruses and fungi that cause disease, with pictures.',
    cards=[
        ('Bacterium', 'Single cell without a nucleus; its DNA floats in the cytoplasm', ('S', INF, 17, None, {'near': (0.66, 0.38)})),
        ('Plasmid', 'Small ring of DNA in bacteria, separate from the chromosome; often carries resistance genes', ('S', INF, 18, None, {'near': (0.33, 0.5)})),
        ('Bacteriophage', 'Virus that infects bacteria by injecting its DNA through a tail', ('S', INF, 6, None, {'near': (0.3, 0.55)})),
        ('SARS-CoV-2', 'Coronavirus that causes COVID-19; spike proteins stud its surface', ('S', INF, 4, None, {'near': (0.73, 0.5)})),
        ('Influenza virus', 'Enveloped RNA virus that causes the flu', ('S', INF, 8, None, {'near': (0.3, 0.55)})),
        ('HIV', 'Retrovirus that infects helper T cells and causes AIDS', ('S', INF, 10, None, {'near': (0.55, 0.38)})),
        ('Adenovirus', 'DNA virus with a 20-sided shell; causes colds and eye infections', ('S', INF, 7, None, {'near': (0.3, 0.45)})),
        ('Tobacco mosaic virus', 'Rod-shaped plant virus; the first virus ever discovered', ('S', INF, 9, None)),
        ('Herpes simplex virus', 'DNA virus that causes cold sores and stays hidden in nerve cells', ('S', INF, 12, None, {'near': (0.47, 0.35)})),
        ('Hepatitis B virus', 'DNA virus that infects the liver', ('S', INF, 11, None, {'near': (0.5, 0.38)})),
        ('Candida albicans', 'Yeast that lives on the body and can cause thrush', ('S', INF, 15, None, {'near': (0.6, 0.33)})),
        ('Aspergillus', 'Mould whose spores can infect the lungs of people with weak immunity', ('S', INF, 15, None, {'near': (0.6, 0.8)})),
    ])

# Hand-placed rings: (slide spec, rings) filled in after looking at the clean slides
MANUAL = {
    # heart, frontal section (slide "Heart (5)")
    'HEART:ra': ('M', H, 7, [(0.405, 0.565, 0.03)]),
    'HEART:rv': ('M', H, 7, [(0.445, 0.775, 0.03)]),
    'HEART:la': ('M', H, 7, [(0.541, 0.47, 0.028)]),
    'HEART:lv': ('M', H, 7, [(0.573, 0.69, 0.03)]),
    'HEART:aorta': ('M', H, 7, [(0.482, 0.283, 0.03)]),
    'HEART:pt': ('M', H, 7, [(0.499, 0.447, 0.025)]),
    'HEART:svc': ('M', H, 7, [(0.396, 0.425, 0.022)]),
    'HEART:ivc': ('M', H, 7, [(0.40, 0.79, 0.022)]),
    'HEART:tri': ('M', H, 7, [(0.452, 0.64, 0.022)]),
    'HEART:mitral': ('M', H, 7, [(0.553, 0.535, 0.022)]),
    'HEART:septum': ('M', H, 7, [(0.515, 0.76, 0.02)]),
    'HEART:chordae': ('M', H, 7, [(0.562, 0.6, 0.022)]),
    # eye, cross-section (slide "Eye structure")
    'EYE:cornea': ('M', O, 5, [(0.549, 0.599, 0.018)], {'crop': EYE}),
    'EYE:iris': ('M', O, 5, [(0.5735, 0.512, 0.014)], {'crop': EYE}),
    'EYE:pupil': ('M', O, 5, [(0.569, 0.592, 0.013)], {'crop': EYE}),
    'EYE:lens': ('M', O, 5, [(0.590, 0.582, 0.022)], {'crop': EYE}),
    'EYE:ciliary': ('M', O, 5, [(0.5875, 0.499, 0.012)], {'crop': EYE}),
    'EYE:vitreous': ('M', O, 5, [(0.69, 0.64, 0.05)], {'crop': EYE}),
    'EYE:retina': ('F', O, 5, ['EC7B5F', 'EFB48F'], {'crop': EYE, 'region': (0.58, 0.3, 0.82, 0.85), 'tol': 30}),
    'EYE:choroid': ('F', O, 5, ['A42149'], {'crop': EYE, 'region': (0.59, 0.3, 0.82, 0.85), 'tol': 40}),
    'EYE:sclera': ('F', O, 5, ['EFF6FC'], {'crop': EYE, 'region': (0.6, 0.3, 0.82, 0.85), 'tol': 14, 'paint': '3B82F6'}),
    # ear
    'EAR:canals': ('M', EN, 11, [(0.688, 0.53, 0.022)]),
    'EAR:auricle': ('M', EN, 11, [(0.1935, 0.528, 0.04)], {'crop': (0.15, 0.2, 0.58, 0.86)}),
    'EAR:canal': ('M', EN, 11, [(0.3465, 0.551, 0.035)], {'crop': (0.15, 0.2, 0.58, 0.86)}),
    # lungs
    'LUNG:alveoli': ('M', R, 10, [(0.575, 0.585, 0.05)]),
    'LUNG:diaphragm': ('M', R, 13, [(0.652, 0.61, 0.03)], {'crop': (0.53, 0.18, 0.79, 0.82)}),
    # kidney, section (slide "Kidney (2)") and colour-coded nephron (slide "Nephron (3)")
    'KIDNEY:cortex': ('F', U, 5, ['DDA198'], {'crop': KID, 'region': KID}),
    'KIDNEY:medulla': ('F', U, 5, ['F0D5CD'], {'crop': KID, 'region': KID, 'tol': 30, 'paint': 'D9466F'}),
    'KIDNEY:pelvis': ('F', U, 5, ['D79641'], {'crop': KID, 'region': KID}),
    'NEPHRON:pct': ('F', U, 9, ['249C24'], {'crop': NEPH, 'region': NEPH, 'tol': 60}),
    'NEPHRON:loop': ('F', U, 9, ['0C6CB4'], {'crop': NEPH, 'region': NEPH, 'tol': 60}),
    'NEPHRON:dct': ('F', U, 9, ['E40C84'], {'crop': NEPH, 'region': NEPH, 'tol': 60}),
    'NEPHRON:cd': ('F', U, 9, ['FCE40C'], {'crop': NEPH, 'region': NEPH, 'tol': 60}),
    # tissues and skin
    'TISSUE:goblet': ('F', T, 5, ['F3F2BC'], {'crop': (0.28, 0.27, 0.7, 0.6), 'region': (0.28, 0.27, 0.7, 0.6), 'tol': 30}),
    'SKIN:follicle': ('M', DE, 3, [(0.647, 0.55, 0.045)]),
    'SKIN:sweat': ('M', DE, 3, [(0.59, 0.63, 0.04)]),
    # reproductive organs
    'REPRO:uterus': ('M', RE, 4, [(0.50, 0.43, 0.065)]),
    'REPRO:tube': ('M', RE, 4, [(0.344, 0.356, 0.025)]),
    'REPRO:ovary': ('M', RE, 4, [(0.338, 0.466, 0.03)]),
    'REPRO:cervix': ('M', RE, 4, [(0.50, 0.62, 0.03)]),
    'REPRO:endometrium': ('F', RE, 4, ['7D003B', 'A5285D'], {'region': (0.43, 0.33, 0.57, 0.63), 'tol': 40}),
    'REPRO:myometrium': ('F', RE, 4, ['E7B7C9'], {'region': (0.39, 0.3, 0.61, 0.64), 'tol': 30, 'paint': 'EC4899'}),
    'REPRO:testis': ('M', RE, 9, [(0.641, 0.65, 0.06)], {'crop': (0.55, 0.2, 0.75, 0.86)}),
    'REPRO:epididymis': ('M', RE, 9, [(0.58, 0.74, 0.03)], {'crop': (0.55, 0.2, 0.75, 0.86)}),
    # cell biology deck
    'CELL:cilia': ('M', T, 9, [(0.36, 0.262, 0.03)], {'crop': (0.17, 0.2, 0.53, 0.75)}),
    'CELL:flagellum': ('F', INF, 17, ['E5654D'], {'crop': (0.15, 0.22, 0.5, 0.92), 'region': (0.15, 0.22, 0.5, 0.92), 'tol': 50}),
}

# Pictures added to the existing decks
EXTRA = {
    'muscular-anatomy.json': [
        ('Muscle fascicle', 'Bundle of muscle fibres wrapped in perimysium', ('M', MU, 6, [(0.435, 0.3, 0.15, 0.115)], {'crop': MUS6})),
        ('Muscle fibre', 'Single long muscle cell with many nuclei', ('M', MU, 6, [(0.51, 0.555, 0.14, 0.11)], {'crop': MUS6})),
        ('Myofibril', 'Rod of contractile filaments inside a muscle fibre', ('M', MU, 6, [(0.58, 0.785, 0.17, 0.1)], {'crop': MUS6})),
        ('Actin', 'Thin filament that the myosin heads pull on', ('L', MU, 12, 'Actin')),
        ('Myosin', 'Thick filament whose heads pull actin during contraction', ('L', MU, 12, 'Myosin molecule')),
        ('Troponin', 'Protein on the thin filament that binds calcium to start contraction', ('L', MU, 12, 'Troponin')),
        ('Tropomyosin', 'Protein strand that covers the binding sites on actin at rest', ('L', MU, 12, 'Tropomyosin')),
        ('Tendon', 'Tough cord of collagen joining a muscle to a bone', ('L', MU, 7, 'Tendon')),
        ('Epimysium', 'Connective tissue around the whole muscle', ('L', MU, 7, 'Epimysium')),
        ('Perimysium', 'Connective tissue around each fascicle', ('L', MU, 7, 'Perimysium')),
        ('Endomysium', 'Connective tissue around each muscle fibre', ('L', MU, 7, 'Endomysium')),
        ('Smooth muscle fibre', 'Spindle-shaped muscle cell in the walls of organs; not under voluntary control', ('S', MU, 8, None, {'near': (0.4, 0.27)})),
    ],
}
CELL_EXTRA = {'Cilia': 'CELL:cilia', 'Flagellum': 'CELL:flagellum'}
FU, FL, BU, BL = (0.2, 0.15, 0.42, 0.57), (0.24, 0.52, 0.38, 0.96), (0.58, 0.15, 0.8, 0.6), (0.6, 0.5, 0.75, 0.96)
MUSCLES = {
    'Sternocleidomastoid': ('M', MU, 3, [(0.3075, 0.29, 0.012)], {'crop': FU}),
    'Trapezius': ('M', MU, 3, [(0.696, 0.355, 0.018)], {'crop': BU}),
    'Deltoid': ('M', MU, 3, [(0.2655, 0.349, 0.018)], {'crop': FU}),
    'Pectoralis major': ('M', MU, 3, [(0.29, 0.362, 0.022)], {'crop': FU}),
    'Biceps brachii': ('M', MU, 3, [(0.26, 0.411, 0.014)], {'crop': FU}),
    'Triceps brachii': ('M', MU, 3, [(0.6278, 0.399, 0.014)], {'crop': BU}),
    'Brachioradialis': ('M', MU, 3, [(0.2515, 0.474, 0.012)], {'crop': FU}),
    'Serratus anterior': ('M', MU, 3, [(0.2778, 0.4116, 0.012)], {'crop': FU}),
    'Rectus abdominis': ('M', MU, 3, [(0.3215, 0.461, 0.02)], {'crop': FU}),
    'External oblique': ('M', MU, 3, [(0.29, 0.461, 0.016)], {'crop': FU}),
    'Latissimus dorsi': ('M', MU, 3, [(0.6575, 0.4363, 0.022)], {'crop': BU}),
    'Infraspinatus': ('M', MU, 3, [(0.654, 0.3648, 0.012)], {'crop': BU}),
    'Teres major': ('M', MU, 3, [(0.647, 0.3834, 0.01)], {'crop': BU}),
    'Erector spinae': ('M', MU, 3, [(0.6733, 0.4493, 0.014)], {'crop': BU}),
    'Gluteus maximus': ('M', MU, 3, [(0.6645, 0.5796, 0.025)], {'crop': BL}),
    'Gluteus medius': ('M', MU, 3, [(0.654, 0.539, 0.012)], {'crop': BL}),
    'Sartorius': ('M', MU, 3, [(0.3355, 0.6433, 0.01)], {'crop': FL}),
    'Rectus femoris': ('M', MU, 3, [(0.29, 0.6371, 0.011)], {'crop': FL}),
    'Vastus lateralis': ('M', MU, 3, [(0.2795, 0.6558, 0.01)], {'crop': FL}),
    'Vastus medialis': ('M', MU, 3, [(0.3068, 0.6993, 0.01)], {'crop': FL}),
    'Adductor longus': ('M', MU, 3, [(0.3093, 0.6029, 0.01)], {'crop': FL}),
    'Biceps femoris': ('M', MU, 3, [(0.654, 0.6744, 0.012)], {'crop': BL}),
    'Semitendinosus': ('M', MU, 3, [(0.6733, 0.6807, 0.01)], {'crop': BL}),
    'Tibialis anterior': ('M', MU, 3, [(0.2918, 0.7864, 0.01)], {'crop': FL}),
    'Gastrocnemius': ('M', MU, 3, [(0.6628, 0.7864, 0.015)], {'crop': BL}),
    'Soleus': ('M', MU, 3, [(0.6575, 0.855, 0.01)], {'crop': BL}),
}


def pic(name, spec):
    if isinstance(spec, str):
        spec = MANUAL.get(spec)
        if spec is None:
            return None
    return make(name, spec)


def build(only=None):
    index_path = os.path.join(ROOT, 'index.json')
    index = json.load(open(index_path))
    for key, deck in DECKS.items():
        if only and key not in only:
            continue
        cards = []
        for front, back, spec in deck['cards']:
            c = {'front': front, 'back': back}
            img = pic(f'{key}-{slug(front)}', spec)
            if img:
                c['image'] = img
            cards.append(c)
        json.dump({'cards': cards}, open(os.path.join(ROOT, f'{key}.json'), 'w'), ensure_ascii=False, indent=1)
        meta = {
            'id': f'featured-{key}', 'file': f'{key}.json', 'title': deck['title'],
            'description': f"{deck['description']} {CREDIT}", 'direction': 'en-en', 'level': deck['level'],
            'author': 'Zekimo', 'count': len(cards), 'category': deck['category'], 'icon': deck['icon'],
        }
        ids = [d['id'] for d in index['decks']]
        if meta['id'] in ids:
            index['decks'][ids.index(meta['id'])] = meta
        else:
            index['decks'].append(meta)
        print(key, len(cards), sum(1 for c in cards if c.get('image')))
    json.dump(index, open(index_path, 'w'), ensure_ascii=False, indent=2)
    open(index_path, 'a').write('\n')


def extras():
    """pictures for the decks that already existed (muscles, cell biology)"""
    p = os.path.join(ROOT, 'muscular-anatomy.json')
    deck = json.load(open(p))
    have = {c['front'] for c in deck['cards']}
    for front, back, spec in EXTRA['muscular-anatomy.json']:
        if front not in have:
            deck['cards'].append({'front': front, 'back': back})
    for c in deck['cards']:
        spec = MUSCLES.get(c['front']) or next((x[2] for x in EXTRA['muscular-anatomy.json'] if x[0] == c['front']), None)
        if spec:
            c['image'] = make('muscle-' + slug(c['front']), spec)
    json.dump(deck, open(p, 'w'), ensure_ascii=False, indent=1)
    print('muscular-anatomy', len(deck['cards']), sum(1 for c in deck['cards'] if c.get('image')))
    p = os.path.join(ROOT, 'cell-biology.json')
    deck = json.load(open(p))
    for c in deck['cards']:
        if c['front'] in CELL_EXTRA:
            img = pic('cell-' + slug(c['front']), CELL_EXTRA[c['front']])
            if img:
                c['image'] = img
    json.dump(deck, open(p, 'w'), ensure_ascii=False, indent=1)
    print('cell-biology', len(deck['cards']), sum(1 for c in deck['cards'] if c.get('image')))
    index_path = os.path.join(ROOT, 'index.json')
    index = json.load(open(index_path))
    for d in index['decks']:
        if d['id'] == 'featured-muscular-anatomy':
            d['count'] = len(json.load(open(os.path.join(ROOT, 'muscular-anatomy.json')))['cards'])
            d['description'] = 'The big muscles taught in anatomy class, front and back, plus muscle fibres and filaments, with pictures. ' + CREDIT
    json.dump(index, open(index_path, 'w'), ensure_ascii=False, indent=2)
    open(index_path, 'a').write('\n')


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args or 'extras' in args:
        extras()
    rest = [a for a in args if a != 'extras']
    if not args or rest:
        build(rest or None)
