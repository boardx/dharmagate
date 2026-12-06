// English visitor copy for the ten ranked routes. Public sources stay on each area.
const intro=(note,stops,observations)=>({note,stops,observations});
export const featuredGuidesEn={
  'DG-52':{summary:'Explore Mount Kōya through the forecourt and the pagoda of a Shingon temple complex.',areas:{
    'intro-walk':intro('Walk an interpreted sample near Mount Kōya. The paths and buildings are illustrative.',
      ['Temple axis','Pagoda forecourt'],['Notice the transition between halls and open courtyards.','Look for the red pagoda as the visual focus of the complex.']),
  }},
  'DG-23':{summary:'Follow a hillside route to the Dharma Drum Mountain educational campus.',areas:{
    'intro-walk':intro('Explore an illustrative hillside walk near Dharma Drum Mountain.',
      ['Hillside path','Education campus'],['Notice how steps, retaining walls and terraces connect.','Read about the campus and its educational role.']),
  }},
  'DG-61':{summary:'Visit Plum Village in southwestern France and explore the area around its three hamlets.',areas:{
    walk:intro('Take a slow walk along an interpreted field path near Lower Hamlet.',
      ['Field pause','Visitor information'],['Take a moment to notice the open fields and the field edge.','Open Plum Village’s visitor guide for practical information.']),
    upper:intro('Check the location and visitor information for Upper Hamlet.',[],[]),
    new:intro('Open the official visitor information for New Hamlet.',[],[]),
  }},
  'DG-71':{summary:'Explore a valley walk inspired by Deer Park Monastery in California.',areas:{
    'intro-walk':intro('Look for changes in the dry valley, sparse vegetation and places to pause.',
      ['Valley path','Walking meditation pause'],['Notice how the path leads from open ground to quieter places.','Consider where this interpreted path makes space to pause without blocking other visitors.']),
  }},
  'DG-01':{summary:'Explore three elevations on Mount Emei, from the foothills to the Golden Summit.',areas:{
    foothill:intro('Follow the forest edge near the foot of the mountain. The visitor path is an original interpretation.',
      ['Mountain view from the forest edge','Foothill forecourt'],['Look up from the forest edge toward the rising terrain.','Compare the open forecourt with the wooded route behind you.']),
    'mid-slope':intro('Explore a wooded mid-slope route in the vicinity of Wannian Temple.',
      ['Bend in the forest path','Temple approach'],['Notice where slope and tree cover change.','Observe how an opening in the landscape marks the approach.']),
    summit:intro('Walk a high ridge and compare the elevations represented by the terrain grid.',
      ['Ridge overlook','Golden Summit viewpoint'],['Look across the ridgeline and down into the surrounding terrain.','Pause at the outlook and open the heritage source to learn about Mount Emei.']),
  }},
  'DG-57':{summary:'Explore a stream-side approach and the monastic courtyard at Songgwangsa.',areas:{
    'intro-walk':intro('Follow an interpreted valley approach inspired by Songgwangsa.',
      ['Stream-side entrance','Monastic forecourt'],['Notice how the stream and bridge narrow the approach.','In the wider forecourt, read about Songgwangsa’s monastic community.']),
  }},
  'DG-59':{summary:'Walk through layers of gates and open space at a digital interpretation of Tongdosa.',areas:{
    'intro-walk':intro('Follow a sequence of gates and courts inspired by Tongdosa.',
      ['Mountain temple gates','Stupa outlook'],['Look for the route that connects the gates.','Read about the relationship between the shrine and the forecourt.']),
  }},
  'DG-24':{summary:'Explore the axial sequence of the Fo Guang Shan Buddha Museum campus.',areas:{
    'intro-walk':intro('Walk along a broad interpreted avenue near the Buddha Museum.',
      ['Museum approach','Open outlook'],['Notice how repeated forms on both sides establish direction.','Pause at the far end of the avenue and open the museum’s website.']),
  }},
  'DG-30':{summary:'Explore a wooded approach inspired by the Tushita Meditation Centre near Dharamsala.',areas:{
    'intro-walk':intro('Follow a hillside path through trees toward the study area.',
      ['Wooded hillside path','Study and retreat area'],['Look for the relation between slope, trees and pauses along the path.','Open the centre’s visitor information to learn about its study and retreat programmes.']),
  }},
  'DG-25':{summary:'Explore the approach to the Mahabodhi Temple Complex at Bodh Gaya.',areas:{
    'intro-walk':intro('Use the main tower’s silhouette to orient yourself on this interpreted approach.',
      ['Garden approach','Bodhi Tree outlook'],['Look for the tower on the approach.','Read the World Heritage source about the landscape associated with the Buddha’s enlightenment.']),
  }},
};
