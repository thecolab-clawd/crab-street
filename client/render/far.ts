// Everything beyond the set (sea, hills, city) is modelled at its true size and distance, then squeezed towards the far
// plane along the line of sight. The picture and the parallax are exact, depth order survives, and the horizon sits where it should.
export const FAR_GLSL = /* glsl */`
vec4 farClip(vec3 w){ vec3 r=w-cameraPosition; float d=length(r); if(d>300.) r*=(580.-84000./d)/d; return projectionMatrix*vec4(mat3(viewMatrix)*r,1.); }`;
