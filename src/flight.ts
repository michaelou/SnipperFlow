import * as T from 'three'

// During the close-up, blur the passing scenery independently of the projectile.
export class FlightLens {
  private view = new T.WebGLRenderTarget(1,1)
  private quadCamera = new T.OrthographicCamera(-1,1,1,-1,0,1)
  private material = new T.ShaderMaterial({
    uniforms: { frame:{value:this.view.texture}, streak:{value:0} },
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D frame;
      uniform float streak;
      void main(){
        vec2 delta=coord-.5;
        vec2 stepUV=vec2(-.004,-.001)+delta*.005;
        vec3 col=vec3(0.);
        for(int i=0;i<9;i++){
          col+=texture2D(frame,coord+stepUV*streak*(float(i)-4.)).rgb;
        }
        col*=1./9.;
        col*=1.-.83*dot(delta,delta);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  private screen = new T.Mesh(new T.PlaneGeometry(2,2),this.material)
  closeup = new T.Scene()
  private dim = new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{amount:{value:0}},transparent:true,depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 coord;uniform float amount;
      void main(){vec2 d=coord-.5;gl_FragColor=vec4(.004,.009,.016,amount*(.8+.5*dot(d,d)));}`
  }))
  constructor(bullet:T.Group,env:T.Texture){
    this.closeup.environment=env;this.closeup.environmentIntensity=.45
    this.closeup.add(bullet,new T.HemisphereLight(0xffefd7,0x596877,1.08))
    const rim=new T.DirectionalLight(0xffbf72,2.4)
    rim.position.set(1,1,-1)
    this.closeup.add(rim)
  }
  render(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,progress:number){
    this.material.uniforms.streak.value=Math.sin(progress*Math.PI)
    this.view.setSize(Math.ceil(renderer.domElement.width*.65),Math.ceil(renderer.domElement.height*.65))
    renderer.setRenderTarget(this.view)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(this.screen,this.quadCamera)
    renderer.autoClear=false
    renderer.clearDepth()
    renderer.render(this.closeup,camera)
    renderer.autoClear=true
  }
  // The victim is staged in the close-up scene, over a darkened world.
  xray(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.PerspectiveCamera,amount:number){
    renderer.render(scene,camera)
    renderer.autoClear=false
    ;(this.dim.material as T.ShaderMaterial).uniforms.amount.value=amount
    renderer.render(this.dim,this.quadCamera)
    renderer.clearDepth()
    renderer.render(this.closeup,camera)
    renderer.autoClear=true
  }
}
